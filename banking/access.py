"""Owner and generation fenced by the LAS control database, including webhooks."""
import os
from contextlib import contextmanager
from contextvars import ContextVar

import psycopg
from fastapi import HTTPException
from psycopg.conninfo import conninfo_to_dict
from psycopg.rows import dict_row

generation_header = ContextVar("generation", default=None)


def connection(name):
    dsn = os.environ.get(name) or os.environ["BANK_DATABASE_URL"]
    params = conninfo_to_dict(dsn)
    if os.environ.get("LAS_BANK_PROFILE") == "synthetic":
        if params.get("host") != "127.0.0.1" or params.get("hostaddr", "127.0.0.1") != "127.0.0.1" or params.get("service"):
            raise HTTPException(503)
    return psycopg.connect(dsn, row_factory=dict_row, connect_timeout=4)


@contextmanager
def fence(owner, *, cleanup=False, webhook=False):
    with connection("BANK_CONTROL_DATABASE_URL") as authority:
        authority.execute("SET LOCAL lock_timeout='5s'")
        authority.execute("SELECT pg_advisory_xact_lock_shared(hashtextextended(%s,0))", (owner,))
        gate = authority.execute("SELECT generation,bank_closing FROM las_bank_access WHERE subject=%s", (owner,)).fetchone()
        if not gate or (not webhook and gate["generation"] != generation_header.get()):
            raise HTTPException(409)
        if bool(gate["bank_closing"]) != cleanup:
            raise HTTPException(409)
        yield


@contextmanager
def database(owner=None, snapshot=False):
    with connection("BANK_DATABASE_URL") as db:
        if snapshot:
            db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ")
        db.execute("SET LOCAL lock_timeout='5s'")
        db.execute("SET LOCAL statement_timeout='12s'")
        role = db.execute("SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user").fetchone()
        if role["rolsuper"] or role["rolbypassrls"]:
            raise HTTPException(503)
        deployment = db.execute("SELECT profile,store_id FROM bank_deployment WHERE singleton").fetchone()
        if not deployment or deployment["profile"] != os.environ.get("LAS_BANK_PROFILE") or str(deployment["store_id"]) != os.environ.get("LAS_BANK_STORE_ID"):
            raise HTTPException(503)
        if owner:
            db.execute("SELECT set_config('las.owner', %s, true)", (owner,))
        yield db
