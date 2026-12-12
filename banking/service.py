"""LAS sandbox service. Only /webhook is intended for public ingress."""
import base64
import hashlib
import hmac
import json
import os
import re
import time
from contextlib import contextmanager
from datetime import datetime, timezone
from uuid import UUID, uuid4

import httpx
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from .access import database, fence, generation_header
from .synthetic import SyntheticProvider
from pydantic import AwareDatetime, BaseModel, TypeAdapter
from starlette.concurrency import run_in_threadpool

from .provider import Provider
from .insights import Permissions, InsightRequest, insight
from psycopg.types.json import Jsonb
from fastapi.responses import JSONResponse
import logging

audit = logging.getLogger("las.banking")


app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


def credentials(authorization: str = Header(default=""), x_las_owner: str = Header(default="")):
    secret = os.environ["LAS_BANK_SERVICE_SECRET"]
    if len(secret) < 32 or not hmac.compare_digest(authorization.encode(), f"Bearer {secret}".encode()):
        raise HTTPException(403)
    if not re.fullmatch("[0-9a-f]{64}", x_las_owner):
        raise HTTPException(400)
    return x_las_owner


@contextmanager
def owner_database(owner):
    with fence(owner), database(owner) as db:
        yield db


@contextmanager
def provider():
    profile = os.environ.get("LAS_BANK_PROFILE")
    if profile == "synthetic":
        yield SyntheticProvider()
        return
    if profile != "sandbox":
        raise HTTPException(503)
    with httpx.Client(base_url="https://api.pluggy.ai", timeout=10) as client:
        api = Provider(client)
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
    return nonce + cipher().encrypt(nonce, json.dumps(snapshot).encode(), aad(row))


def decrypt(row):
    data = bytes(row["ciphertext"])
    return json.loads(cipher().decrypt(data[:12], data[12:], aad(row)))


@app.post("/token")
def token(owner=Depends(credentials)):
    reference = uuid4()
    with owner_database(owner) as db, provider() as api:
        db.execute("INSERT INTO bank_connections(reference,owner_id) VALUES (%s,%s)", (reference, owner))
        session = api.token(reference)
        db.execute("UPDATE bank_connections SET token_valid_until=clock_timestamp()+interval '31 minutes' WHERE reference=%s", (reference,))
    return {**session, "reference": reference}


class Attachment(BaseModel):
    reference: UUID
    item: UUID


def sync(db, row, item_id, api):
    item = api.request("GET", f"/items/{item_id}")
    connector = item["connector"]
    allowed = {123} if os.environ.get("LAS_BANK_PROFILE") == "synthetic" else {int(s) for s in os.environ["PLUGGY_SANDBOX_CONNECTORS"].split(",")}
    if (item["id"] != str(item_id) or item.get("clientUserId") != str(row["reference"])
            or connector["id"] not in allowed or connector.get("isSandbox") is not True
            or connector.get("isOpenFinance") is not True or row["item_id"] not in (None, item_id)):
        raise HTTPException(403)
    db.execute("UPDATE bank_connections SET item_id=%s WHERE reference=%s", (item_id, row["reference"]))
    expires = item.get("consentExpiresAt")
    if expires:
        expires = TypeAdapter(AwareDatetime).validate_python(expires)
    if item["status"] != "UPDATED" or item.get("executionStatus") != "SUCCESS" or (expires and expires <= datetime.now(timezone.utc)):
        db.execute("DELETE FROM bank_snapshots WHERE reference=%s", (row["reference"],))
        return
    snapshot = api.snapshot(item_id, item.get("products") or [])
    db.execute("""
        INSERT INTO bank_snapshots(reference,owner_id,institution,expires_at,ciphertext)
        VALUES (%s,%s,%s,%s,%s) ON CONFLICT(reference) DO UPDATE SET
        institution=excluded.institution, expires_at=excluded.expires_at,
        ciphertext=excluded.ciphertext, updated_at=now()
    """, (row["reference"], row["owner_id"], connector["name"], expires, encrypt(row, snapshot)))


@app.post("/attach")
def attach(body: Attachment, owner=Depends(credentials)):
    with owner_database(owner) as db:
        row = db.execute("SELECT * FROM bank_connections WHERE reference=%s AND owner_id=%s AND revoked_at IS NULL FOR UPDATE",
                         (body.reference, owner)).fetchone()
        if not row:
            raise HTTPException(404)
        with provider() as api:
            sync(db, row, body.item, api)
    return {"ok": True}


@app.get("/accounts")
def accounts(owner=Depends(credentials)):
    with owner_database(owner) as db:
        return read_accounts(db, owner)


def read_accounts(db, owner, export=False):
    rows = db.execute("""
            SELECT c.reference,c.owner_id,c.revoked_at,s.institution,s.updated_at,s.expires_at,s.ciphertext
            FROM bank_connections c LEFT JOIN bank_snapshots s ON s.reference=c.reference
            AND (%s OR s.expires_at IS NULL OR s.expires_at > now())
            WHERE c.owner_id=%s AND (%s OR c.revoked_at IS NOT NULL OR c.item_id IS NOT NULL) ORDER BY c.created_at
        """, (export, owner, export)).fetchall()
    return [{"reference": row["reference"], "revocationPending": bool(row["revoked_at"]), "institution": row["institution"],
             "updated": row["updated_at"], "expires": row["expires_at"],
             **(decrypt(row) if row["ciphertext"] else {"accounts": [], "transactions": []})} for row in rows]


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
    for row in rows:
        with database(owner) as db:
            target = db.execute("SELECT * FROM bank_connections WHERE reference=%s AND revoked_at IS NOT NULL FOR UPDATE",
                                (row["reference"],)).fetchone()
            if target:
                with provider() as api:
                    if target["item_id"] is None and os.environ.get("LAS_BANK_PROFILE") != "synthetic":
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
    with fence(owner, cleanup=True):
        return {**revoke(owner), "subject": owner, "generation": generation_header.get()}


@app.get("/privacy/export")
def export(owner=Depends(credentials)):
    with fence(owner), database(owner, snapshot=True) as db:
        grants, memory = preferences(db, owner)
        records = read_accounts(db, owner, export=True)
        for record in records:
            for kind in ("accounts", "investments", "transactions"):
                for entry in record.get(kind, []):
                    entry.pop("itemId", None)
        return {"complete": True, "subject": owner, "generation": generation_header.get(),
                "snapshotAt": db.execute("SELECT transaction_timestamp() AS ts").fetchone()["ts"],
                "connections": records, "preferences": grants, "memory": memory}


def signed(body, header):
    match = re.fullmatch(r"t=(\d{1,12}),v1=([0-9a-f]{64})", header)
    if not match or abs(time.time() - int(match[1])) > 300:
        return False
    key = os.environ["PLUGGY_WEBHOOK_SECRET"]
    if not key:
        return False
    expected = hmac.new(key.encode(), match[1].encode() + b"." + body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(match[2], expected)


def notify(event):
    name = event.get("event")
    if name not in {"item/created", "item/updated", "item/error", "item/deleted",
                    "transactions/updated", "transactions/created", "transactions/deleted"}:
        return
    item_id = UUID(event["itemId"])
    reference = UUID(event["clientUserId"]) if event.get("clientUserId") else None
    with database() as db:
        db.execute("SELECT set_config('las.event_item', %s, true), set_config('las.event_ref', %s, true)",
                   (str(item_id), str(reference) if reference else ""))
        route = db.execute("""SELECT reference,owner_id FROM bank_connections WHERE item_id=%s
            OR (item_id IS NULL AND reference=%s)""", (item_id, reference)).fetchone()
    if not route:
        return
    owner = route["owner_id"]
    with database(owner) as db:
        pending = db.execute("SELECT * FROM bank_connections WHERE reference=%s AND revoked_at IS NOT NULL FOR UPDATE",
                             (route["reference"],)).fetchone()
        if pending:
            if not pending["item_id"] and reference == pending["reference"]:
                with provider() as api:
                    item = api.request("GET", f"/items/{item_id}")
                    if item.get("id") != str(item_id) or item.get("clientUserId") != str(reference):
                        raise HTTPException(403)
                db.execute("UPDATE bank_connections SET item_id=%s WHERE reference=%s", (item_id, reference))
            return
    with fence(owner, webhook=True), database(owner) as db:
        row = db.execute("""SELECT * FROM bank_connections WHERE reference=%s AND owner_id=%s AND revoked_at IS NULL
            AND (item_id=%s OR (item_id IS NULL AND reference=%s)) FOR UPDATE""",
            (route["reference"], owner, item_id, reference)).fetchone()
        if not row:
            return
        receipt = db.execute("""
            INSERT INTO bank_webhook_receipts(event_id,reference) VALUES (%s,%s)
            ON CONFLICT DO NOTHING RETURNING event_id
        """, (UUID(event["eventId"]), row["reference"])).fetchone()
        if receipt is None:
            return
        if name == "item/deleted":
            if row["item_id"] != item_id:
                return
            db.execute("UPDATE bank_permissions SET memory=NULL WHERE owner_id=%s", (owner,))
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
    await run_in_threadpool(notify, json.loads(body))
    return {"ok": True}


@app.middleware("http")
async def safe_errors(request, call_next):
    if request.url.path != "/webhook" and (
        request.headers.get("x-las-profile", "") != os.environ.get("LAS_BANK_PROFILE") or
        request.headers.get("x-las-store", "") != os.environ.get("LAS_BANK_STORE_ID")
    ):
        return JSONResponse({"detail": "Operação indisponível."}, status_code=403)
    generation_header.set(request.headers.get("x-las-generation"))
    try:
        response = await call_next(request)
    except Exception:
        # Provider and validation exceptions can contain confidential payloads.
        audit.error("banking_request_failed")
        return JSONResponse({"detail": "Serviço bancário indisponível."}, status_code=503)
    route = request.scope.get("route")
    audit.info("banking_request route=%s status=%s", getattr(route, "path", "unknown"), response.status_code)
    response.headers["Cache-Control"] = "private, no-store"
    return response


def preferences(db, owner):
    row = db.execute("SELECT grants,memory FROM bank_permissions WHERE owner_id=%s FOR UPDATE", (owner,)).fetchone()
    grants = Permissions.model_validate(row["grants"]) if row else Permissions()
    grants.external = False
    memory = None
    if row and row["memory"] and grants.memory:
        memory = decrypt({"owner_id": owner, "reference": "lesson", "ciphertext": row["memory"]})
    return grants, memory


@app.get("/permissions")
def read_permissions(owner=Depends(credentials)):
    with owner_database(owner) as db:
        grants, memory = preferences(db, owner)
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
