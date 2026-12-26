"""Run with python -m unittest banking.test_service (optional TEST_BANK_DSN)."""
import secrets
import base64
import hashlib
import hmac
import json
import os
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

import httpx
import psycopg
from psycopg import sql
from psycopg.conninfo import conninfo_to_dict, make_conninfo
from cryptography.exceptions import InvalidTag
from fastapi import HTTPException
from fastapi.testclient import TestClient

from . import service as s
from .provider import Provider


class SandboxTest(unittest.TestCase):
    def setUp(self):
        self.owner = "1" * 64
        self.item, self.account, self.txn = uuid4(), uuid4(), uuid4()
        self.connector = {"id": 123, "isSandbox": True, "isOpenFinance": True, "name": "FinPilot Test"}
        self.environment = patch.dict(os.environ, {"PLUGGY_SANDBOX_CONNECTORS": "123",
            "BANK_AES_KEY": base64.b64encode(os.urandom(32)).decode(), "PLUGGY_WEBHOOK_SECRET": "test-only"})
        self.environment.start()
        self.addCleanup(self.environment.stop)
        for key in list(os.environ):
            if key.startswith(("FINPILOT_BANK_", "LAS_BANK_")) or key in {"BANK_DATABASE_URL", "BANK_CONTROL_DATABASE_URL"}:
                del os.environ[key]
        self.rows = [{"id": str(self.txn), "accountId": str(self.account), "description": "Compra",
                      "currencyCode": "BRL", "status": "POSTED", "date": "2026-12-03T00:00:00Z",
                      "amount": -25.30, "category": "Supermarket", "merchant": {"cnpj": "discard"}}]
        self.reference = None

    def transport(self, request):
        path = request.url.path
        if path.startswith("/connectors/"):
            data = self.connector
        elif path == "/connect_token":
            self.reference = json.loads(request.content)["options"]["clientUserId"]
            data = {"accessToken": "temporary"}
        elif path.startswith("/items/"):
            if request.method == "DELETE":
                return httpx.Response(204)
            data = {"id": str(self.item), "clientUserId": self.reference, "status": "UPDATED",
                    "executionStatus": "SUCCESS", "connector": self.connector}
        elif path == "/v2/items":
            self.assertEqual(request.url.params["clientUserId"], self.reference)
            data = {"results": [], "next": None}
        elif path == "/accounts":
            data = {"page": 1, "total": 1, "totalPages": 1, "results": [{"id": str(self.account), "itemId": str(self.item),
                "name": "Conta teste", "type": "BANK", "balance": "100.25", "currencyCode": "BRL", "taxNumber": "discard"}]}
        elif path == "/v2/transactions":
            data = {"next": None, "results": self.rows}
        else:
            self.fail("Unexpected provider endpoint")
        return httpx.Response(200, json=data)

    @contextmanager
    def api(self, transport=None, *, personal=False):
        with httpx.Client(transport=httpx.MockTransport(transport or self.transport), base_url="https://api.pluggy.ai") as client:
            yield Provider(client, personal=personal)

    def test_projection_and_foreign_account(self):
        with self.api() as api:
            snapshot = api.snapshot(self.item)
            self.assertNotIn("discard", json.dumps(snapshot))
            self.assertEqual(len(snapshot["transactions"]), 1)
            self.rows[0]["accountId"] = str(uuid4())
            with self.assertRaises(ValueError):
                api.snapshot(self.item)

    def test_only_open_finance_sandbox(self):
        with self.api() as api:
            self.connector["isSandbox"] = False
            with self.assertRaises(ValueError):
                api.token(uuid4())

    def test_personal_accounts_card_and_transaction_cursor(self):
        card, payment = str(uuid4()), str(uuid4())

        def transport(request):
            params = request.url.params
            if request.url.path == "/accounts" and params["page"] == "2":
                return httpx.Response(200, json={"page": 2, "total": 2, "totalPages": 2, "results": [{
                    "id": card, "itemId": str(self.item), "type": "CREDIT", "subtype": "CREDIT_CARD",
                    "name": "Cartão teste", "balance": 34.25, "currencyCode": "BRL", "number": "discard",
                }]})
            if request.url.path == "/accounts":
                return httpx.Response(200, json={**self.transport(request).json(), "total": 2, "totalPages": 2})
            if request.url.path == "/investments":
                return httpx.Response(200, json={"page": 1, "total": 0, "totalPages": 0, "results": []})
            if params["accountId"] == card:
                return httpx.Response(200, json={"next": None, "results": [
                    {**self.rows[0], "id": str(uuid4()), "accountId": card, "amount": 34.25, "status": "PENDING"}]})
            if "after" in params:
                self.assertEqual(dict(params), {"accountId": str(self.account), "after": "ab+/="})
                return httpx.Response(200, json={"next": None, "results": [
                    {**self.rows[0], "id": payment, "amount": 5.25}]})
            return httpx.Response(200, json={"next": f"?accountId={self.account}&after=ab%2B%2F%3D", "results": self.rows})

        with self.api(transport, personal=True) as api:
            snapshot = api.snapshot(self.item, ["ACCOUNTS", "TRANSACTIONS", "CREDIT_CARDS", "INVESTMENTS"])
        self.assertEqual({row["type"] for row in snapshot["accounts"]}, {"BANK", "CREDIT"})
        self.assertEqual(len(snapshot["transactions"]), 3)
        self.assertEqual(snapshot["investments"], [])
        self.assertNotIn("discard", json.dumps(snapshot))
        totals = s.insight([snapshot], s.InsightRequest(month="2026-12", operation="totals"))
        self.assertEqual(totals, "Entradas de R$ 5,25 e saídas de R$ 25,30 em contas bancárias (BRL).")

    def test_personal_incomplete_or_inconsistent_holdings(self):
        with self.api(personal=True) as api:
            first = {**api.request("GET", "/accounts"), "total": 2, "totalPages": 2}
            second = {**first, "page": 2}
            for pages in ([{**first, "totalPages": 1}], [first, first], [first, second],
                          [first, {**second, "total": 1}], [first, {**second, "results": []}],
                          [{**first, "total": 5001}], [{**first, "totalPages": 101}],
                          [{**first, "results": [{**first["results"][0], "itemId": str(uuid4())}]}]):
                with self.subTest(pages=pages), patch.object(api, "request", side_effect=pages), self.assertRaises(ValueError):
                    api.snapshot(self.item)

    def test_personal_invalid_cursor_or_conflicting_transaction(self):
        for cursor in ("?after=", "?after=x&after=y", f"?accountId={uuid4()}&after=x", "?after=repeat"):
            def transport(request):
                if request.url.path == "/accounts":
                    return self.transport(request)
                return httpx.Response(200, json={"next": cursor, "results": self.rows})

            with self.subTest(cursor=cursor), self.api(transport, personal=True) as api, self.assertRaises(ValueError):
                api.snapshot(self.item)
        self.rows.append({**self.rows[0], "amount": -99})
        with self.api(personal=True) as api, self.assertRaises(ValueError):
            api.snapshot(self.item)

    def test_personal_rate_limit_respects_provider_reset(self):
        def throttled(request):
            return httpx.Response(429, headers={"RateLimit-Reset": "45", "Retry-After": "1"})
        with self.api(throttled, personal=True) as api, patch("banking.provider.time.sleep") as delay:
            with self.assertRaises(httpx.HTTPStatusError):
                api.snapshot(self.item)
            delay.assert_not_called()

    def test_signature_freshness_and_body(self):
        raw = b'{"event":"item/updated"}'
        def signature(ts):
            digest = hmac.new(b"test-only", str(ts).encode()+b"."+raw, hashlib.sha256).hexdigest()
            return f"t={ts},v1={digest}"
        now = int(time.time())
        self.assertTrue(s.signed(raw, signature(now)))
        self.assertFalse(s.signed(raw+b" ", signature(now)))
        self.assertFalse(s.signed(raw, signature(now-350)))

    def test_read_retry_is_bounded_and_no_personal_remote_mutation(self):
        statuses = iter((503, 429, 200))
        calls = []

        def transport(request):
            calls.append(request.method)
            return httpx.Response(next(statuses), json={"ok": True})

        with httpx.Client(transport=httpx.MockTransport(transport), base_url="https://api.pluggy.ai") as client:
            api = Provider(client, personal=True)
            with patch("banking.provider.time.sleep") as delay:
                self.assertEqual(api.request("GET", f"/items/{self.item}"), {"ok": True})
                self.assertEqual(delay.call_count, 2)
            for method, path in (("PATCH", f"/items/{self.item}"), ("DELETE", f"/items/{self.item}"),
                                 ("POST", "/connect_token"), ("GET", "/v2/items")):
                with self.assertRaises(ValueError):
                    api.request(method, path)
        self.assertEqual(calls, ["GET", "GET", "GET"])

    def test_local_category_wins_for_insights(self):
        row = {**self.rows[0], "amount": "-25.30"}
        connection = {"accounts": [{"id": row["accountId"], "type": "BANK"}], "transactions": [row],
                      "reviews": {row["id"]: {"kind": "individual", "category": "transporte"}}}
        query = s.InsightRequest(month="2026-12", operation="details")
        self.assertIn("0,00", s.insight([connection], query))
        self.assertEqual(row["category"], "Supermarket")

    def test_cipher_binds_owner_and_connection(self):
        row = {"owner_id": self.owner, "reference": self.item}
        row["ciphertext"] = s.encrypt(row, {"balance": "42.00"})
        self.assertEqual(s.decrypt(row)["balance"], "42.00")
        with self.assertRaises(InvalidTag):
            s.decrypt({**row, "owner_id": "2"*64})

    @unittest.skipUnless(os.environ.get("TEST_BANK_DSN"), "Set TEST_BANK_DSN to run the PostgreSQL integration")
    def test_postgres_lifecycle(self):
        schema = "las_test_" + uuid4().hex
        dsn = os.environ["TEST_BANK_DSN"]
        params = conninfo_to_dict(dsn)
        self.assertTrue(params.get("host") == "127.0.0.1" and params.get("hostaddr", "127.0.0.1") == "127.0.0.1"
                        and not params.get("service"), "TEST_BANK_DSN must use a loopback test database")
        fixture_movements = self.rows.copy()
        dsn = make_conninfo(dsn, hostaddr="127.0.0.1")
        with psycopg.connect(dsn, autocommit=True) as admin:
            admin.execute(sql.SQL("CREATE SCHEMA {}").format(sql.Identifier(schema)))
            try:
                role = "las_runtime_" + uuid4().hex
                password = secrets.token_hex(24)
                admin.execute(sql.SQL("CREATE ROLE {} LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD {}").format(sql.Identifier(role), sql.Literal(password)))
                admin.execute(sql.SQL("SET search_path TO {}").format(sql.Identifier(schema)))
                migration = Path(__file__).with_name("schema.sql").read_text()
                admin.execute(migration)
                admin.execute(migration)
                admin.execute("""CREATE TABLE las_bank_access(subject text PRIMARY KEY,generation text,bank_closing text,
                    bank_store uuid,bank_profile text,bank_required boolean DEFAULT false)""")
                admin.execute("INSERT INTO las_bank_access VALUES (%s,'v1',NULL),(%s,'v1',NULL)", (self.owner, "2"*64))
                admin.execute(sql.SQL("GRANT USAGE ON SCHEMA {} TO {}").format(sql.Identifier(schema),sql.Identifier(role)))
                admin.execute(sql.SQL("GRANT SELECT,INSERT,UPDATE,DELETE ON bank_connections,bank_snapshots,bank_permissions,bank_webhook_receipts TO {}").format(sql.Identifier(role)))
                admin.execute(sql.SQL("GRANT SELECT ON las_bank_access TO {}").format(sql.Identifier(role)))
                store = admin.execute("UPDATE bank_deployment SET profile='synthetic' RETURNING store_id").fetchone()[0]
                admin.execute(sql.SQL("GRANT SELECT ON bank_deployment TO {}").format(sql.Identifier(role)))
                runtime = make_conninfo(dsn, user=role, password=password, options="-c search_path="+schema)
                s.generation_header.set("v1")
                with patch.dict(os.environ, {"BANK_DATABASE_URL":runtime, "BANK_CONTROL_DATABASE_URL":runtime, "FINPILOT_BANK_STORE_ID":str(store), "FINPILOT_BANK_PROFILE":"synthetic"}):
                    with patch.object(s, "provider", self.api):
                        session = s.token(self.owner)
                        attach = s.Attachment(reference=session["reference"], item=self.item)
                        with self.assertRaises(HTTPException):
                            s.attach(attach, "2"*64)
                        s.attach(attach, self.owner)
                        self.assertEqual(s.accounts("2"*64), [])
                        query = s.InsightRequest(month="2026-12", operation="details")
                        with self.assertRaises(HTTPException):
                            s.bank_insight(query, self.owner)
                        s.save_permissions(s.Permissions(details=True, education=True, memory=True), self.owner)
                        self.assertIn("25,30", s.bank_insight(query, self.owner)["summary"])
                        s.bank_insight(s.InsightRequest(month="2026-12", operation="education"), self.owner)
                        self.assertIsNotNone(s.read_permissions(self.owner)["memory"])
                        s.save_permissions(s.Permissions(), self.owner)
                        self.assertIsNone(s.read_permissions(self.owner)["memory"])
                        with s.database("2"*64) as peer:
                            identity = peer.execute("SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user").fetchone()
                            self.assertEqual(identity, {"rolsuper": False, "rolbypassrls": False})
                            for table in ("bank_connections","bank_snapshots","bank_permissions","bank_webhook_receipts"):
                                self.assertEqual(peer.execute(sql.SQL("SELECT * FROM {}").format(sql.Identifier(table))).fetchall(), [])
                        s.disconnect(attach.reference, "2"*64)
                        self.assertEqual(len(s.accounts(self.owner)), 1)
                        self.assertEqual(len(s.export(self.owner)["connections"]), 1)
                        self.rows.clear()
                        event = {"event":"transactions/deleted", "eventId":str(uuid4()), "itemId":str(self.item)}
                        s.notify(event)
                        s.notify(event)
                        self.assertEqual(s.accounts(self.owner)[0]["transactions"], [])
                        with patch.dict(os.environ, {"FINPILOT_BANK_PROFILE":"sandbox"}):
                            with self.assertRaises(HTTPException):
                                s.disconnect(attach.reference, self.owner)
                        with patch.object(Provider, "request", side_effect=RuntimeError("provider offline")):
                            with self.assertRaises(RuntimeError):
                                s.disconnect(attach.reference, self.owner)
                        revoked = s.accounts(self.owner)[0]
                        self.assertTrue(revoked["revocationPending"])
                        self.assertEqual(revoked["accounts"], [])
                        s.notify(event)
                        with self.assertRaises(HTTPException):
                            s.attach(attach, self.owner)
                        s.disconnect(attach.reference, self.owner)
                        s.notify(event)
                        self.assertEqual(s.accounts(self.owner), [])
                        # Legacy pending token, no callback. Reconcile only after token expiry.
                        admin.execute("UPDATE bank_deployment SET profile='sandbox'")
                        with patch.dict(os.environ, {"FINPILOT_BANK_PROFILE":"sandbox"}):
                            unused = s.token(self.owner)["reference"]
                            with self.assertRaises(HTTPException):
                                s.disconnect(unused, self.owner)
                            admin.execute("UPDATE bank_connections SET token_valid_until=now()-interval '1 minute' WHERE reference=%s", (unused,))
                            self.assertTrue(s.disconnect(unused, self.owner)["complete"])
                        # Quarantine a legacy banking owner absent from the authority.
                        stale_ref = uuid4()
                        admin.execute("INSERT INTO bank_connections(reference,owner_id) VALUES(%s,%s)", (stale_ref,"3"*64))
                        with self.assertRaises(HTTPException):
                            s.accounts("3"*64)
                        admin.execute("DELETE FROM bank_connections WHERE reference=%s", (stale_ref,))
                    self.rows = fixture_movements
                    self.check_personal_lifecycle(admin, store)
            finally:
                admin.execute(sql.SQL("DROP SCHEMA {} CASCADE").format(sql.Identifier(schema)))
                admin.execute(sql.SQL("DROP ROLE IF EXISTS {}").format(sql.Identifier(role)))

    def check_personal_lifecycle(self, admin, store):
        extra = uuid4()
        extra_account, extra_movement = str(uuid4()), str(uuid4())
        state = {"connector": 200, "execution": "SUCCESS", "failure": False, "missing": False,
                 "products_denied": False, "status": "UPDATED"}
        calls = []

        def transport(request):
            path = request.url.path
            calls.append((request.method, path))
            if path == "/auth":
                self.assertEqual(request.method, "POST")
                return httpx.Response(200, json={"apiKey": "fake-key"})
            self.assertEqual(request.method, "GET")
            if path.startswith("/items/"):
                if state["missing"]:
                    return httpx.Response(404)
                return httpx.Response(200, json={"id": path.split("/")[-1], "status": state["status"],
                    "executionStatus": state["execution"], "consentExpiresAt": "2099-02-01T00:00:00Z",
                    "connector": {"id": state["connector"], "name": "Banco fictício", "isSandbox": False}})
            if path == "/accounts" and state.get("truncated"):
                return httpx.Response(200, json={**self.transport(request).json(), "total": 2})
            if path == "/accounts" and request.url.params["itemId"] == str(extra):
                page = self.transport(request).json()
                page["results"][0].update(id=extra_account, itemId=str(extra), name="Conta reserva")
                return httpx.Response(200, json=page)
            if path == "/v2/transactions":
                if request.url.params["accountId"] == extra_account:
                    return httpx.Response(200, json={"next": None, "results": [
                        {**self.rows[0], "id": extra_movement, "accountId": extra_account}]})
                if state["products_denied"]:
                    return httpx.Response(403)
                if state["failure"]:
                    return httpx.Response(503)
                return httpx.Response(200, json={"next": None, "results": self.rows})
            return self.transport(request)

        @contextmanager
        def personal_api():
            with httpx.Client(transport=httpx.MockTransport(transport), base_url="https://api.pluggy.ai") as client:
                api = Provider(client, personal=True)
                api.authenticate()
                yield api

        def signed_event(event):
            body = json.dumps(event).encode()
            now = str(int(time.time()))
            signature = hmac.new(b"test-only", now.encode() + b"." + body, hashlib.sha256).hexdigest()
            return {"content": body, "headers": {"x-pluggy-signature": f"t={now},v1={signature}"}}

        admin.execute("UPDATE bank_deployment SET profile='personal'")
        secret = "test-only-banking" * 4
        headers = {"Authorization": f"Bearer {secret}", "X-LAS-Owner": self.owner,
                   "X-LAS-Generation": "v1", "X-LAS-Profile": "personal", "X-LAS-Store": str(store)}
        environment = {"FINPILOT_BANK_PROFILE": "personal", "FINPILOT_BANK_PERSONAL_OWNER": self.owner,
                       "PLUGGY_PERSONAL_ITEMS": f"{self.item},{extra}", "FINPILOT_BANK_SERVICE_SECRET": secret,
                       "PLUGGY_CLIENT_ID": "fake-id", "PLUGGY_CLIENT_SECRET": "fake-secret"}
        with patch.dict(os.environ, environment), patch.object(s, "provider", personal_api), TestClient(s.app) as client:
            options = client.get("/personal/options", headers=headers).json()
            self.assertEqual(options["slots"], [1, 2])
            self.assertNotIn(str(self.item), json.dumps(options))
            self.assertEqual(client.get("/accounts", headers=headers).json(), [])
            self.assertEqual(client.get("/privacy/export", headers=headers).json()["connections"], [])
            self.assertEqual(options["labels"], ["Conexão 1", "Conexão 2"])
            selection = {"slot": 1, "selection": options["selection"]}
            with patch.dict(os.environ, {"PLUGGY_PERSONAL_LABELS": '["Principal","Reserva"]'}):
                names = client.get("/personal/options", headers=headers).json()
                self.assertEqual(names["labels"], ["Principal", "Reserva"])
                self.assertNotIn(str(self.item), json.dumps(names))
                self.assertNotEqual(names["selection"], selection["selection"])
                self.assertEqual(client.post("/personal/connect", headers=headers, json=selection).status_code, 409)
            for labels in ('["Um"]', '["A","A"]', '["A",9]', '["A","B\\n"]', 'bad',
                           json.dumps([str(self.item).upper(), "B"]), json.dumps(["ID " + self.item.hex, "B"]),
                           '["fake-secret","Outro"]', '["Cópia FAKE-ID","Outro"]'):
                with patch.dict(os.environ, {"PLUGGY_PERSONAL_LABELS": labels}):
                    self.assertEqual(client.get("/personal/options", headers=headers).status_code, 503)
            self.assertEqual(client.post("/personal/connect", headers=headers, json=selection).status_code, 409)
            admin.execute("UPDATE las_bank_access SET bank_store=%s,bank_profile='personal',bank_required=true WHERE subject=%s",
                          (store, self.owner))
            self.assertEqual(client.post("/token", headers=headers).status_code, 403)
            self.assertEqual(client.post("/attach", headers=headers, json={
                "reference": str(uuid4()), "item": str(self.item)}).status_code, 403)
            with patch.dict(os.environ, {"PLUGGY_PERSONAL_ITEMS": f"{extra},{self.item}"}):
                self.assertEqual(client.post("/personal/connect", headers=headers, json=selection).status_code, 409)
            self.assertEqual(client.get("/personal/options", headers={**headers, "X-LAS-Owner": "2"*64}).status_code, 403)
            self.assertEqual(client.get("/personal/options", headers={**headers, "X-LAS-Generation": "old"}).status_code, 409)
            event = {"event": "item/updated", "eventId": str(uuid4()), "itemId": str(self.item),
                     "clientUserId": str(uuid4())}
            self.assertEqual(client.post("/webhook", **signed_event(event)).status_code, 200)
            self.assertEqual(calls, [])
            state["connector"] = 201
            self.assertEqual(client.post("/personal/connect", headers=headers, json=selection).status_code, 403)
            self.assertEqual(admin.execute("SELECT count(*) FROM bank_connections").fetchone()[0], 0)
            state["connector"] = 200
            state["products_denied"] = True
            self.assertEqual(client.post("/personal/connect", headers=headers, json=selection).status_code, 403)
            self.assertEqual(admin.execute("SELECT count(*) FROM bank_connections").fetchone()[0], 0)
            state["products_denied"] = False

            def connect():
                with TestClient(s.app) as parallel:
                    response = parallel.post("/personal/connect", headers=headers, json=selection)
                    self.assertEqual(response.status_code, 200)
                    return response.json()["reference"]

            with ThreadPoolExecutor(max_workers=2) as executor:
                reference, duplicate = list(executor.map(lambda _: connect(), range(2)))
            self.assertEqual(reference, duplicate)
            self.assertEqual(client.get("/personal/options", headers=headers).json()["slots"], [2])
            records = client.get("/accounts", headers=headers).json()
            self.assertEqual(records[0]["status"], "ready")
            self.assertEqual(len(records[0]["transactions"]), 1)
            self.assertNotIn(str(self.item), json.dumps(records))
            review = {"kind": "match", "localId": "manual-a", "version": records[0]["version"],
                      "reference": reference, "movement": records[0]["transactions"][0]["id"],
                      "date": "2026-12-03", "cents": -2530}
            self.assertEqual(client.post("/review", headers=headers, json={**review, "cents": 2530}).status_code, 409)
            self.assertEqual(client.post("/review", headers=headers, json=review).status_code, 200)
            self.assertEqual(client.post("/review", headers=headers, json=review).status_code, 409)
            records = client.get("/accounts", headers=headers).json()
            self.assertEqual(records[0]["reviews"][review["movement"]]["localId"], "manual-a")
            state["truncated"] = True
            self.assertEqual(client.post(f"/accounts/{reference}/sync", headers=headers).status_code, 503)
            self.assertEqual(client.get("/accounts", headers=headers).json(), records)
            state["truncated"] = False
            state["status"] = "UPDATING"
            self.assertEqual(client.post(f"/accounts/{reference}/sync", headers=headers).json()["status"], "pending")
            self.assertEqual(client.get("/accounts", headers=headers).json()[0]["transactions"], [])
            state["status"] = "UPDATED"
            self.assertEqual(client.post(f"/accounts/{reference}/sync", headers=headers).json()["status"], "ready")
            records = client.get("/accounts", headers=headers).json()
            self.assertEqual(records[0]["reviews"][review["movement"]]["localId"], "manual-a")
            bad_event = signed_event(event)
            self.assertEqual(client.post("/webhook", **{**bad_event, "content": b"{}"}).status_code, 403)
            state["failure"] = True
            self.assertEqual(client.post("/webhook", **signed_event(event)).status_code, 503)
            self.assertEqual(admin.execute("SELECT count(*) FROM bank_webhook_receipts").fetchone()[0], 0)
            self.assertEqual(client.get("/accounts", headers=headers).json(), records)
            state["failure"] = False
            self.assertEqual(client.post("/webhook", **signed_event(event)).status_code, 200)
            before = len(calls)
            self.assertEqual(client.post("/webhook", **signed_event(event)).status_code, 200)
            self.assertEqual(len(calls), before)

            admin.execute("UPDATE bank_snapshots SET updated_at=now()-interval '25 hours'")
            stale = client.get("/accounts", headers=headers).json()[0]
            self.assertEqual(stale["status"], "stale")
            self.assertFalse(stale["transactions"])
            self.assertEqual(client.post("/review", headers=headers, json={**review, "version": records[0]["version"]}).status_code, 409)
            admin.execute("UPDATE bank_connections SET consent_expires_at=now()")
            expired = client.get("/accounts", headers=headers).json()[0]
            self.assertEqual(expired["status"], "expired")
            self.assertEqual(expired["transactions"], [])
            exported = client.get("/privacy/export", headers=headers).json()["connections"][0]
            self.assertEqual(exported["status"], "expired")
            self.assertEqual(exported["reviews"], records[0]["reviews"])
            self.assertEqual(len(exported["accounts"]), 1)
            self.assertNotIn(str(self.item), json.dumps(exported))
            # Another active connection was explicitly reconciled during the first one's lapse.
            second = client.post("/personal/connect", headers=headers, json={**selection, "slot": 2})
            self.assertEqual(second.status_code, 200)
            other = second.json()["reference"]
            self.assertNotEqual(other, reference)
            self.assertEqual(client.get("/personal/options", headers=headers).json()["slots"], [])
            records = client.get("/accounts", headers=headers).json()
            self.assertEqual([r["status"] for r in records], ["expired", "ready"])
            self.assertNotIn(str(extra), json.dumps(records))
            self.assertEqual(records[1]["accounts"][0]["id"], extra_account)
            other_review = {**review, "reference": other, "version": records[1]["version"], "movement": extra_movement}
            self.assertEqual(client.post("/review", headers=headers, json=other_review).status_code, 200)
            self.assertEqual(client.post(f"/accounts/{reference}/sync", headers=headers).json()["status"], "ready")
            renewed, active = client.get("/accounts", headers=headers).json()
            self.assertFalse(renewed.get("reviews"))
            self.assertEqual(active["reviews"][extra_movement]["localId"], "manual-a")
            self.assertEqual(client.delete(f"/accounts/{other}", headers=headers).status_code, 200)
            self.assertEqual(client.get("/accounts", headers=headers).json(), [renewed])
            state["execution"] = "USER_AUTHORIZATION_REVOKED"
            sync = client.post(f"/accounts/{reference}/sync", headers=headers)
            self.assertEqual(sync.json()["status"], "revoked")
            state["execution"] = "SUCCESS"
            state["missing"] = True
            self.assertEqual(client.post(f"/accounts/{reference}/sync", headers=headers).json()["status"], "unavailable")
            before = len(calls)
            with patch.object(s, "provider", side_effect=AssertionError("Unexpected remote call")):
                self.assertEqual(client.delete(f"/accounts/{reference}", headers=headers).json(), {"complete": True})
            self.assertEqual(len(calls), before)
            self.assertEqual(client.get("/accounts", headers=headers).json(), [])
            self.assertEqual(admin.execute("SELECT count(*) FROM bank_snapshots").fetchone()[0], 0)
            state["missing"] = False
            connect()
            with patch.object(s, "provider", side_effect=AssertionError("Unexpected remote call")):
                # A signed deletion still applies after removing the item from local configuration.
                with patch.dict(os.environ, {"PLUGGY_PERSONAL_ITEMS": str(extra)}):
                    notice = {**event, "event": "item/deleted", "eventId": str(uuid4())}
                    self.assertEqual(client.post("/webhook", **signed_event(notice)).status_code, 200)
                    self.assertEqual(client.get("/privacy/export", headers=headers).json()["connections"], [])
                late = {**event, "event": "item/updated", "eventId": str(uuid4())}
                self.assertEqual(client.post("/webhook", **signed_event(late)).status_code, 200)
                self.assertEqual(client.get("/accounts", headers=headers).json(), [])
                self.assertEqual(admin.execute("SELECT count(*) FROM bank_snapshots").fetchone()[0], 0)
            for invalid in [f"{extra},{extra}", "not-a-uuid", ",".join(str(uuid4()) for _ in range(6))]:
                with patch.dict(os.environ, {"PLUGGY_PERSONAL_ITEMS": invalid}):
                    self.assertEqual(client.get("/personal/options", headers=headers).status_code, 503)
            admin.execute("""UPDATE las_bank_access SET bank_store=NULL,bank_profile=NULL,bank_closing='closing'
                WHERE subject=%s""", (self.owner,))
            with patch.object(s, "provider", side_effect=AssertionError("Unexpected remote call")):
                self.assertEqual(client.delete("/privacy/erase", headers=headers).json(),
                                 {"complete": True, "subject": self.owner, "generation": "v1"})
