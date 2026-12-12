"""Run with python -m unittest banking.test_service (optional TEST_BANK_DSN)."""
import secrets
import base64
import hashlib
import hmac
import json
import os
import time
import unittest
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

import httpx
import psycopg
from psycopg import sql
from psycopg.conninfo import make_conninfo
from cryptography.exceptions import InvalidTag
from fastapi import HTTPException

from . import service as s
from .provider import Provider


class SandboxTest(unittest.TestCase):
    def setUp(self):
        self.owner = "1" * 64
        self.item, self.account, self.txn = uuid4(), uuid4(), uuid4()
        self.connector = {"id": 123, "isSandbox": True, "isOpenFinance": True, "name": "LAS Test"}
        self.environment = patch.dict(os.environ, {"PLUGGY_SANDBOX_CONNECTORS": "123",
            "BANK_AES_KEY": base64.b64encode(os.urandom(32)).decode(), "PLUGGY_WEBHOOK_SECRET": "test-only"})
        self.environment.start()
        self.addCleanup(self.environment.stop)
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
            data = {"totalPages": 1, "results": [{"id": str(self.account), "itemId": str(self.item),
                "name": "Conta teste", "type": "BANK", "balance": "100.25", "currencyCode": "BRL", "taxNumber": "discard"}]}
        elif path == "/v2/transactions":
            data = {"next": None, "results": self.rows}
        else:
            self.fail("Unexpected provider endpoint")
        return httpx.Response(200, json=data)

    @contextmanager
    def api(self):
        with httpx.Client(transport=httpx.MockTransport(self.transport), base_url="https://api.pluggy.ai") as client:
            yield Provider(client)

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

    def test_signature_freshness_and_body(self):
        raw = b'{"event":"item/updated"}'
        def signature(ts):
            digest = hmac.new(b"test-only", str(ts).encode()+b"."+raw, hashlib.sha256).hexdigest()
            return f"t={ts},v1={digest}"
        now = int(time.time())
        self.assertTrue(s.signed(raw, signature(now)))
        self.assertFalse(s.signed(raw+b" ", signature(now)))
        self.assertFalse(s.signed(raw, signature(now-350)))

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
                admin.execute("CREATE TABLE las_bank_access(subject text PRIMARY KEY,generation text,bank_closing text)")
                admin.execute("INSERT INTO las_bank_access VALUES (%s,'v1',NULL),(%s,'v1',NULL)", (self.owner, "2"*64))
                admin.execute(sql.SQL("GRANT USAGE ON SCHEMA {} TO {}").format(sql.Identifier(schema),sql.Identifier(role)))
                admin.execute(sql.SQL("GRANT SELECT,INSERT,UPDATE,DELETE ON bank_connections,bank_snapshots,bank_permissions,bank_webhook_receipts TO {}").format(sql.Identifier(role)))
                admin.execute(sql.SQL("GRANT SELECT ON las_bank_access TO {}").format(sql.Identifier(role)))
                store = admin.execute("UPDATE bank_deployment SET profile='synthetic' RETURNING store_id").fetchone()[0]
                admin.execute(sql.SQL("GRANT SELECT ON bank_deployment TO {}").format(sql.Identifier(role)))
                runtime = make_conninfo(dsn, user=role, password=password, options="-c search_path="+schema)
                s.generation_header.set("v1")
                with patch.dict(os.environ, {"BANK_DATABASE_URL":runtime, "BANK_CONTROL_DATABASE_URL":runtime, "LAS_BANK_STORE_ID":str(store), "LAS_BANK_PROFILE":"synthetic"}):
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
                        with patch.dict(os.environ, {"LAS_BANK_PROFILE":"sandbox"}):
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
                        with patch.dict(os.environ, {"LAS_BANK_PROFILE":"sandbox"}):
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
            finally:
                admin.execute(sql.SQL("DROP SCHEMA {} CASCADE").format(sql.Identifier(schema)))
                admin.execute(sql.SQL("DROP ROLE IF EXISTS {}").format(sql.Identifier(role)))
