"""FinPilot bank service. Only the signed webhook supports external callers."""
import base64
import hashlib
import hmac
import json
import os
import re
import time
import unicodedata
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

import httpx
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from .access import database, fence, generation_header, require_owner
from .environment import finpilot_env, required_env
from .synthetic import SyntheticProvider
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, TypeAdapter
from starlette.concurrency import run_in_threadpool

from .provider import Provider
from .review import Review, apply_review, retain_reviews, snapshot_version
from .insights import Permissions, InsightRequest, insight
from psycopg.types.json import Jsonb
from fastapi.responses import JSONResponse
import logging

audit = logging.getLogger("finpilot.banking")


app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


def credentials(authorization: str = Header(default=""), x_las_owner: str = Header(default="")):
    secret = required_env("BANK_SERVICE_SECRET")
    if len(secret) < 32 or not hmac.compare_digest(authorization.encode(), f"Bearer {secret}".encode()):
        raise HTTPException(403)
    if not re.fullmatch("[0-9a-f]{64}", x_las_owner):
        raise HTTPException(400)
    require_owner(x_las_owner)
    return x_las_owner


def lock_writes(db, owner):
    # Different key from the generation fence. Take it before any per-connection locks.
    db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,1))", (owner,))


@contextmanager
def owner_database(owner):
    with fence(owner), database(owner) as db:
        lock_writes(db, owner)
        yield db


@contextmanager
def provider():
    profile = finpilot_env("BANK_PROFILE")
    if profile == "synthetic":
        yield SyntheticProvider()
        return
    if profile not in {"sandbox", "personal"}:
        raise HTTPException(503)
    with httpx.Client(base_url="https://api.pluggy.ai", timeout=5, trust_env=profile != "personal") as client:
        api = Provider(client, personal=profile == "personal")
        api.authenticate()
        yield api


def cipher():
    key = base64.b64decode(os.environ["BANK_AES_KEY"], validate=True)
    if len(key) != 32:
        raise ValueError("Expected AES-256 key")
    return AESGCM(key)


def aad(row):
    return f"{row['owner_id']}:{row['reference']}".encode()


def encrypt(row, snapshot):
    nonce = os.urandom(12)
    payload = json.dumps(snapshot).encode()
    if len(payload) > 6 * 1024 * 1024:
        raise ValueError("Snapshot size limit")
    return nonce + cipher().encrypt(nonce, payload, aad(row))


def decrypt(row):
    data = bytes(row["ciphertext"])
    return json.loads(cipher().decrypt(data[:12], data[12:], aad(row)))


@app.post("/token")
def token(owner=Depends(credentials)):
    if finpilot_env("BANK_PROFILE") == "personal":
        raise HTTPException(403)
    reference = uuid4()
    with owner_database(owner) as db, provider() as api:
        db.execute("INSERT INTO bank_connections(reference,owner_id) VALUES (%s,%s)", (reference, owner))
        session = api.token(reference)
        db.execute("UPDATE bank_connections SET token_valid_until=clock_timestamp()+interval '31 minutes' WHERE reference=%s", (reference,))
    return {**session, "reference": reference}


class Attachment(BaseModel):
    reference: UUID
    item: UUID


def validate_item(row, item_id, item):
    connector = item["connector"]
    if item["id"] != str(item_id) or row["item_id"] not in (None, item_id):
        raise HTTPException(403)
    profile = finpilot_env("BANK_PROFILE")
    if profile == "personal":
        if item_id not in personal_items() or type(connector["id"]) is not int or connector["id"] != 200 or connector.get("isSandbox") is not False:
            raise HTTPException(403)
    else:
        allowed = {123} if profile == "synthetic" else {int(s) for s in os.environ["PLUGGY_SANDBOX_CONNECTORS"].split(",")}
        if (item.get("clientUserId") != str(row["reference"]) or connector["id"] == 200 or connector["id"] not in allowed
                or connector.get("isSandbox") is not True or connector.get("isOpenFinance") is not True):
            raise HTTPException(403)


def item_state(item, expires):
    execution = item.get("executionStatus")
    error = (item.get("error") or {}).get("code")
    if "USER_AUTHORIZATION_REVOKED" in (execution, error):
        return "revoked"
    if ("USER_AUTHORIZATION_EXPIRED" in (execution, error)
            or (expires and expires <= datetime.now(timezone.utc))):
        return "expired"
    if item["status"] == "UPDATED" and execution == "SUCCESS":
        return "ready"
    if item["status"] in {"UPDATING", "CREATED", "WAITING_USER_INPUT", "WAITING_USER_ACTION"}:
        return "pending"
    return "unavailable"


def clear_snapshot(db, row):
    db.execute("DELETE FROM bank_snapshots WHERE reference=%s", (row["reference"],))
    db.execute("UPDATE bank_permissions SET memory=NULL WHERE owner_id=%s", (row["owner_id"],))


def sync(db, row, item_id, api, *, initial=False):
    try:
        item = api.request("GET", f"/items/{item_id}")
        validate_item(row, item_id, item)
    except (httpx.HTTPStatusError, HTTPException) as exc:
        status = exc.response.status_code if isinstance(exc, httpx.HTTPStatusError) else exc.status_code
        if status not in {403, 404}:
            raise
        if initial or row["item_id"] is None:
            raise HTTPException(403) from None
        clear_snapshot(db, row)
        db.execute("UPDATE bank_connections SET state='unavailable' WHERE reference=%s", (row["reference"],))
        return "unavailable"
    expires = item.get("consentExpiresAt")
    expires = TypeAdapter(AwareDatetime).validate_python(expires) if expires is not None else None
    status = item_state(item, expires)
    name = TypeAdapter(str).validate_python(item["connector"]["name"])
    if not 1 <= len(name) <= 256:
        raise ValueError("Invalid institution name")
    if status == "ready":
        try:
            snapshot = api.snapshot(item_id, item.get("products") or [])
        except httpx.HTTPStatusError as exc:
            if exc.response.status_code not in {403, 404}:
                raise
            if initial or row["item_id"] is None:
                raise HTTPException(403) from None
            clear_snapshot(db, row)
            db.execute("UPDATE bank_connections SET state='unavailable' WHERE reference=%s", (row["reference"],))
            return "unavailable"
        previous = db.execute("SELECT * FROM bank_snapshots WHERE reference=%s FOR UPDATE", (row["reference"],)).fetchone()
        if previous:
            retain_reviews(decrypt(previous), snapshot)
            # A different, live connection may have been reviewed while this one was inactive.
            decisions = snapshot.get("reviews", {})
            ids = {d["localId"] for d in decisions.values() if d.get("localId")}
            if ids:
                for active in live_snapshots(db, row["owner_id"]):
                    if active["reference"] == row["reference"]:
                        continue
                    used = {d.get("localId") for d in decrypt(active).get("reviews", {}).values()}
                    for key in list(decisions):
                        if decisions[key].get("localId") in ids.intersection(used):
                            del decisions[key]
        db.execute("""
        INSERT INTO bank_snapshots(reference,owner_id,institution,expires_at,ciphertext)
        VALUES (%s,%s,%s,%s,%s) ON CONFLICT(reference) DO UPDATE SET
        institution=excluded.institution, expires_at=excluded.expires_at,
        ciphertext=excluded.ciphertext, updated_at=now()
        """, (row["reference"], row["owner_id"], name, expires, encrypt(row, snapshot)))
    elif status in {"revoked", "expired"}:
        clear_snapshot(db, row)
    # Pending or temporarily unavailable: keep encrypted annotations for retry, hidden from ordinary reads.
    db.execute("""UPDATE bank_connections SET item_id=%s,state=%s,institution=%s,consent_expires_at=%s
        WHERE reference=%s""", (item_id, status, name, expires, row["reference"]))
    return status


def personal_items():
    raw = os.environ.get("PLUGGY_PERSONAL_ITEMS", "")
    items = []
    if raw:
        for value in raw.split(","):
            value = value.strip()
            if not re.fullmatch(r"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}", value):
                raise HTTPException(503)
            items.append(UUID(value))
    if len(items) > 5 or len(items) != len(set(items)):
        raise HTTPException(503)
    return items


def personal_labels(items):
    # Optional administrator aliases. Never derive names from identifiers or account numbers.
    raw = os.environ.get("PLUGGY_PERSONAL_LABELS")
    if raw is None:
        return [f"Conexão {i}" for i in range(1, len(items) + 1)]
    try:
        labels = json.loads(raw)
    except (ValueError, RecursionError):
        raise HTTPException(503) from None
    protected = [os.environ[key].casefold() for key in (
        "PLUGGY_CLIENT_ID", "PLUGGY_CLIENT_SECRET", "PLUGGY_WEBHOOK_SECRET",
        "BANK_AES_KEY") if os.environ.get(key)]
    if secret := finpilot_env("BANK_SERVICE_SECRET"):
        protected.append(secret.casefold())
    if (not isinstance(labels, list) or len(labels) != len(items)
            or any(not isinstance(x, str) or not 1 <= len(x) <= 40 or x != x.strip()
                   or any(unicodedata.category(c).startswith("C") for c in x)
                   or re.search(r"[0-9a-f]{32}", x.casefold().replace("-", ""))
                   or any(value in x.casefold() for value in protected) for x in labels)
            or len(set(labels)) != len(labels)):
        raise HTTPException(503)
    return labels


def personal_selection(items, owner):
    message = json.dumps([owner, generation_header.get(), required_env("BANK_STORE_ID"),
                          list(map(str, items)), personal_labels(items)], separators=(",", ":"))
    return hmac.new(required_env("BANK_SERVICE_SECRET").encode(), message.encode(), hashlib.sha256).hexdigest()


def require_personal():
    if finpilot_env("BANK_PROFILE") != "personal":
        raise HTTPException(403)


@app.get("/personal/options")
def personal_options(owner=Depends(credentials)):
    require_personal()
    with fence(owner, allow_unbound=True) as bound, database(owner) as db:
        items = personal_items()
        linked = {row["item_id"] for row in db.execute("SELECT item_id FROM bank_connections WHERE owner_id=%s", (owner,))} if bound else set()
        slots = [i for i, item_id in enumerate(items, 1) if item_id not in linked] if len(linked) < 5 else []
        labels = personal_labels(items)
        return {"slots": slots, "labels": [labels[i - 1] for i in slots], "configured": bool(items),
                "selection": personal_selection(items, owner)}


class PersonalSlot(BaseModel):
    model_config = ConfigDict(extra="forbid")
    slot: int = Field(strict=True, ge=1, le=5)
    selection: str = Field(pattern=r"^[0-9a-f]{64}$")


@app.post("/personal/connect")
def personal_connect(body: PersonalSlot, owner=Depends(credentials)):
    require_personal()
    with owner_database(owner) as db:
        items = personal_items()
        if not hmac.compare_digest(personal_selection(items, owner), body.selection):
            raise HTTPException(409)
        if body.slot > len(items):
            raise HTTPException(404)
        item_id = items[body.slot - 1]
        linked = db.execute("SELECT item_id FROM bank_connections WHERE owner_id=%s", (owner,)).fetchall()
        if len(linked) >= 5 and not any(entry["item_id"] == item_id for entry in linked):
            raise HTTPException(409)
        created = db.execute("""INSERT INTO bank_connections(reference,owner_id,item_id) VALUES (%s,%s,%s)
            ON CONFLICT(item_id) DO NOTHING RETURNING reference""", (uuid4(), owner, item_id)).fetchone()
        row = db.execute("""SELECT * FROM bank_connections WHERE item_id=%s AND owner_id=%s
            AND revoked_at IS NULL FOR UPDATE""", (item_id, owner)).fetchone()
        if not row:
            raise HTTPException(409)
        with provider() as api:
            status = sync(db, row, item_id, api, initial=bool(created))
        return {"ok": True, "reference": row["reference"], "status": status}


@app.post("/attach")
def attach(body: Attachment, owner=Depends(credentials)):
    if finpilot_env("BANK_PROFILE") == "personal":
        raise HTTPException(403)
    with owner_database(owner) as db:
        row = db.execute("SELECT * FROM bank_connections WHERE reference=%s AND owner_id=%s AND revoked_at IS NULL FOR UPDATE",
                         (body.reference, owner)).fetchone()
        if not row:
            raise HTTPException(404)
        with provider() as api:
            sync(db, row, body.item, api)
    return {"ok": True}


@app.post("/accounts/{reference}/sync")
def sync_account(reference: UUID, owner=Depends(credentials)):
    with owner_database(owner) as db:
        row = db.execute("""SELECT * FROM bank_connections WHERE reference=%s AND owner_id=%s
            AND revoked_at IS NULL AND item_id IS NOT NULL FOR UPDATE""", (reference, owner)).fetchone()
        if not row:
            raise HTTPException(404)
        if finpilot_env("BANK_PROFILE") == "personal" and row["item_id"] not in personal_items():
            raise HTTPException(403)
        with provider() as api:
            status = sync(db, row, row["item_id"], api)
        return {"ok": True, "reference": reference, "status": status}


def live_snapshots(db, owner):
    personal = finpilot_env("BANK_PROFILE") == "personal"
    allowed = personal_items() if personal else None
    return db.execute("""SELECT c.reference,c.owner_id,c.item_id,s.ciphertext FROM bank_connections c
        JOIN bank_snapshots s ON s.reference=c.reference WHERE c.owner_id=%s AND c.revoked_at IS NULL
        AND (s.expires_at IS NULL OR s.expires_at>clock_timestamp())
        AND (c.consent_expires_at IS NULL OR c.consent_expires_at>clock_timestamp())
        AND (%s::uuid[] IS NULL OR (c.item_id=ANY(%s) AND s.updated_at>clock_timestamp()-interval '24 hours'))
        AND (c.state IS NULL OR c.state='ready') ORDER BY c.reference FOR UPDATE OF c,s""",
        (owner, allowed, allowed)).fetchall()


@app.post("/review")
def review(body: Review, owner=Depends(credentials)):
    with owner_database(owner) as db:
        current = None
        for row in live_snapshots(db, owner):
            if row["reference"] == body.reference:
                current = row
            if body.localId:
                for key, decision in decrypt(row).get("reviews", {}).items():
                    if decision.get("localId") == body.localId and (row["reference"] != body.reference or key != str(body.movement)):
                        raise HTTPException(409)
        if not current or snapshot_version(current) != body.version:
            raise HTTPException(409)
        data = decrypt(current)
        apply_review(data, body)
        db.execute("UPDATE bank_snapshots SET ciphertext=%s WHERE reference=%s",
                   (encrypt(current, data), current["reference"]))
    return {"ok": True}


@app.get("/accounts")
def accounts(owner=Depends(credentials)):
    with fence(owner, allow_unbound=True) as bound, database(owner) as db:
        return read_accounts(db, owner) if bound else []


def read_accounts(db, owner, export=False):
    rows = db.execute("""
            SELECT c.reference,c.owner_id,c.item_id,c.revoked_at,
              coalesce(c.institution,s.institution) AS institution,s.updated_at,
              coalesce(c.consent_expires_at,s.expires_at) AS expires_at,s.ciphertext,
              CASE WHEN c.revoked_at IS NOT NULL THEN 'revoked'
                WHEN coalesce(c.consent_expires_at,s.expires_at) <= clock_timestamp() THEN 'expired'
                ELSE coalesce(c.state,CASE WHEN s.ciphertext IS NULL THEN 'pending' ELSE 'ready' END) END AS status
            FROM bank_connections c LEFT JOIN bank_snapshots s ON s.reference=c.reference
            WHERE c.owner_id=%s AND (%s OR c.revoked_at IS NOT NULL OR c.item_id IS NOT NULL)
            ORDER BY c.created_at,c.reference
        """, (owner, export)).fetchall()
    allowed = set(personal_items()) if not export and finpilot_env("BANK_PROFILE") == "personal" else None
    records = []
    for row in rows:
        status = row["status"]
        if allowed is not None and row["item_id"] not in allowed:
            status = "unavailable"
        if status == "ready" and row["expires_at"] and row["expires_at"] <= datetime.now(timezone.utc):
            status = "expired"
        snapshot = {"accounts": [], "transactions": []}
        if allowed is not None and row["updated_at"] is not None:
            snapshot["refreshBy"] = row["updated_at"] + timedelta(hours=24)
            if status == "ready" and snapshot["refreshBy"] <= datetime.now(timezone.utc):
                status = "stale"
        if (export or status == "ready") and row["ciphertext"]:
            snapshot.update(decrypt(row))
            if not export:
                snapshot["version"] = snapshot_version(row)
            for kind in ("accounts", "investments", "transactions"):
                for entry in snapshot.get(kind, []):
                    entry.pop("itemId", None)
        records.append({"reference": row["reference"], "revocationPending": bool(row["revoked_at"]),
                        "institution": row["institution"], "updated": row["updated_at"], "expires": row["expires_at"],
                        "status": status, **snapshot})
    return records


def remove(db, row, api):
    if row["item_id"]:
        try:
            api.request("DELETE", f"/items/{row['item_id']}")
        except httpx.HTTPStatusError as exc:
            if exc.response.status_code != 404:
                raise
    db.execute("DELETE FROM bank_connections WHERE reference=%s", (row["reference"],))


def revoke(owner, reference=None):
    # Phase one commits before any remote call. Row locks serialize attach and webhook.
    with database(owner) as db:
        rows = db.execute("""UPDATE bank_connections SET revoked_at=coalesce(revoked_at,now())
            WHERE owner_id=%s AND (%s::uuid IS NULL OR reference=%s) RETURNING reference""",
            (owner, reference, reference)).fetchall()
        for row in rows:
            db.execute("DELETE FROM bank_snapshots WHERE reference=%s", (row["reference"],))
            db.execute("DELETE FROM bank_webhook_receipts WHERE reference=%s", (row["reference"],))
        if reference is None:
            db.execute("DELETE FROM bank_permissions WHERE owner_id=%s", (owner,))
        elif rows:
            db.execute("UPDATE bank_permissions SET memory=NULL WHERE owner_id=%s", (owner,))
        if finpilot_env("BANK_PROFILE") == "personal":
            db.execute("DELETE FROM bank_connections WHERE owner_id=%s AND (%s::uuid IS NULL OR reference=%s)",
                       (owner, reference, reference))
            return {"complete": True}
    for row in rows:
        with database(owner) as db:
            target = db.execute("SELECT * FROM bank_connections WHERE reference=%s AND revoked_at IS NOT NULL FOR UPDATE",
                                (row["reference"],)).fetchone()
            if target:
                with provider() as api:
                    if target["item_id"] is None and finpilot_env("BANK_PROFILE") != "synthetic":
                        valid = db.execute("""SELECT clock_timestamp()<coalesce(token_valid_until,created_at+interval '1 hour') AS valid
                            FROM bank_connections WHERE reference=%s""", (target["reference"],)).fetchone()
                        if valid["valid"]:
                            raise HTTPException(503)
                        api.reconcile_unattached(target["reference"])
                    remove(db, target, api)
    return {"complete": True}


@app.delete("/accounts/{reference}")
def disconnect(reference: UUID, owner=Depends(credentials)):
    with fence(owner):
        return revoke(owner, reference)


@app.delete("/privacy/erase")
def forget(owner=Depends(credentials)):
    with fence(owner, cleanup=True, allow_unbound=True) as bound:
        return {**(revoke(owner) if bound else {"complete": True}), "subject": owner, "generation": generation_header.get()}


@app.get("/privacy/export")
def export(owner=Depends(credentials)):
    with fence(owner, allow_unbound=True) as bound, database(owner, snapshot=True) as db:
        grants, memory = preferences(db, owner, export=True) if bound else (Permissions(), None)
        records = read_accounts(db, owner, export=True) if bound else []
        return {"complete": True, "subject": owner, "generation": generation_header.get(),
                "snapshotAt": db.execute("SELECT transaction_timestamp() AS ts").fetchone()["ts"],
                "connections": records, "preferences": grants, "memory": memory}


def signed(body, header):
    match = re.fullmatch(r"t=(\d{1,12}),v1=([0-9a-f]{64})", header)
    if not match or abs(time.time() - int(match[1])) > 300:
        return False
    key = os.environ.get("PLUGGY_WEBHOOK_SECRET")
    if not key:
        return False
    expected = hmac.new(key.encode(), match[1].encode() + b"." + body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(match[2], expected)


def notify(event):
    name = event.get("event")
    if name not in {"item/created", "item/updated", "item/error", "item/deleted",
                    "item/waiting_user_input", "item/waiting_user_action",
                    "transactions/updated", "transactions/created", "transactions/deleted"}:
        return
    personal = finpilot_env("BANK_PROFILE") == "personal"
    try:
        item_id = UUID(event["itemId"])
        event_id = UUID(event["eventId"])
    except (KeyError, ValueError, TypeError, AttributeError):
        raise HTTPException(400) from None
    if personal and name != "item/deleted" and item_id not in personal_items():
        return
    reference = None
    if not personal and event.get("clientUserId"):
        try:
            reference = UUID(event["clientUserId"])
        except (ValueError, TypeError, AttributeError):
            pass
    with database() as db:
        db.execute("SELECT set_config('las.event_item', %s, true), set_config('las.event_ref', %s, true)",
                   (str(item_id), str(reference) if reference else ""))
        route = db.execute("""SELECT reference,owner_id FROM bank_connections WHERE item_id=%s
            OR (item_id IS NULL AND reference=%s) ORDER BY item_id NULLS LAST LIMIT 1""", (item_id, reference)).fetchone()
    if not route:
        return
    owner = route["owner_id"]
    if not personal:
        with database(owner) as db:
            pending = db.execute("SELECT * FROM bank_connections WHERE reference=%s AND revoked_at IS NOT NULL FOR UPDATE",
                                 (route["reference"],)).fetchone()
            if pending:
                if not pending["item_id"] and reference == pending["reference"]:
                    with provider() as api:
                        validate_item(pending, item_id, api.request("GET", f"/items/{item_id}"))
                    db.execute("UPDATE bank_connections SET item_id=%s WHERE reference=%s", (item_id, reference))
                return
    with fence(owner, webhook=True), database(owner) as db:
        lock_writes(db, owner)
        row = db.execute("""SELECT * FROM bank_connections WHERE reference=%s AND owner_id=%s AND revoked_at IS NULL
            AND (item_id=%s OR (item_id IS NULL AND reference=%s)) FOR UPDATE""",
            (route["reference"], owner, item_id, reference)).fetchone()
        if not row or (row["state"] == "revoked" and name != "item/deleted"):
            return
        receipt = db.execute("""
            INSERT INTO bank_webhook_receipts(event_id,reference) VALUES (%s,%s)
            ON CONFLICT DO NOTHING RETURNING event_id
        """, (event_id, row["reference"])).fetchone()
        if receipt is None:
            return
        if name == "item/deleted":
            if row["item_id"] != item_id:
                return
            # A signed deletion is terminal. Never consult a stale proxy to undo it.
            clear_snapshot(db, row)
            db.execute("DELETE FROM bank_connections WHERE reference=%s", (row["reference"],))
        else:
            with provider() as api:
                sync(db, row, item_id, api)


@app.post("/webhook")
async def webhook(request: Request):
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > 131072:
            raise HTTPException(413)
        body.extend(chunk)
    if not signed(body, request.headers.get("x-pluggy-signature", "")):
        raise HTTPException(403)
    try:
        event = json.loads(body)
    except (UnicodeError, ValueError):
        raise HTTPException(400) from None
    if not isinstance(event, dict) or not isinstance(event.get("event"), str):
        raise HTTPException(400)
    await run_in_threadpool(notify, event)
    return {"ok": True}


@app.middleware("http")
async def safe_errors(request, call_next):
    try:
        if request.url.path != "/webhook" and (
            request.headers.get("x-las-profile", "") != finpilot_env("BANK_PROFILE") or
            request.headers.get("x-las-store", "") != finpilot_env("BANK_STORE_ID")
        ):
            return JSONResponse({"detail": "Operação indisponível."}, status_code=403)
        generation_header.set(request.headers.get("x-las-generation"))
        response = await call_next(request)
    except Exception:
        # Provider and validation exceptions can contain confidential payloads.
        audit.error("banking_request_failed")
        return JSONResponse({"detail": "Serviço bancário indisponível."}, status_code=503)
    route = request.scope.get("route")
    audit.info("banking_request route=%s status=%s", getattr(route, "path", "unknown"), response.status_code)
    response.headers["Cache-Control"] = "private, no-store"
    return response


@app.exception_handler(RequestValidationError)
async def invalid_request(request, error):
    return JSONResponse({"detail": "Dados inválidos."}, status_code=422)


def preferences(db, owner, *, export=False):
    row = db.execute("SELECT grants,memory FROM bank_permissions WHERE owner_id=%s FOR UPDATE", (owner,)).fetchone()
    grants = Permissions.model_validate(row["grants"]) if row else Permissions()
    grants.external = False
    memory = None
    if row and row["memory"] and grants.memory:
        allowed = personal_items() if not export and finpilot_env("BANK_PROFILE") == "personal" else None
        blocked = not export and db.execute("""SELECT 1 FROM bank_connections c LEFT JOIN bank_snapshots s USING(reference)
            WHERE c.owner_id=%s AND (c.revoked_at IS NOT NULL OR c.state IN ('expired','revoked','unavailable','pending')
              OR coalesce(c.consent_expires_at,s.expires_at) <= clock_timestamp()
              OR (%s::uuid[] IS NOT NULL AND (NOT (c.item_id=ANY(%s)) OR s.updated_at<=clock_timestamp()-interval '24 hours')))
            LIMIT 1""", (owner, allowed, allowed)).fetchone()
        if not blocked:
            memory = decrypt({"owner_id": owner, "reference": "lesson", "ciphertext": row["memory"]})
    return grants, memory


@app.get("/permissions")
def read_permissions(owner=Depends(credentials)):
    with fence(owner, allow_unbound=True) as bound, database(owner) as db:
        grants, memory = preferences(db, owner) if bound else (Permissions(), None)
    return {"grants": grants, "memory": memory}


@app.post("/permissions")
def save_permissions(body: Permissions, owner=Depends(credentials)):
    if body.external:
        raise HTTPException(403)
    with owner_database(owner) as db:
        db.execute("""
            INSERT INTO bank_permissions(owner_id,grants) VALUES (%s,%s)
            ON CONFLICT(owner_id) DO UPDATE SET grants=excluded.grants,
            memory=CASE WHEN %s THEN bank_permissions.memory ELSE NULL END
        """, (owner, Jsonb(body.model_dump()), body.memory and body.education))
    return {"ok": True}


@app.post("/insight")
def bank_insight(body: InsightRequest, owner=Depends(credentials)):
    with owner_database(owner) as db:
        grants, _ = preferences(db, owner)
        if not getattr(grants, body.operation):
            raise HTTPException(403)
        result = insight(read_accounts(db, owner), body)
        if grants.memory and body.operation == "education":
            memory = encrypt({"owner_id": owner, "reference": "lesson"}, {"month": body.month, "lesson": result})
            db.execute("UPDATE bank_permissions SET memory=%s WHERE owner_id=%s", (memory, owner))
    return {"summary": result, "external": grants.external}
