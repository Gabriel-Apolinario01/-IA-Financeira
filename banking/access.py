"""Owner and generation fenced by the FinPilot control database, including webhooks."""
import hmac
import os
import re
from contextlib import contextmanager
from contextvars import ContextVar

import psycopg
from fastapi import HTTPException
from psycopg.conninfo import conninfo_to_dict
from psycopg.rows import dict_row

from .environment import finpilot_env

generation_header = ContextVar("generation", default=None)


def connection(name):
    dsn = os.environ.get(name) or os.environ["BANK_DATABASE_URL"]
    params = conninfo_to_dict(dsn)
    profile = finpilot_env("BANK_PROFILE")
    if profile in {"synthetic", "personal"}:
        if params.get("host") != "127.0.0.1" or params.get("hostaddr", "127.0.0.1") != "127.0.0.1" or params.get("service"):
            raise HTTPException(503)
    if profile == "personal":
        return psycopg.connect(dsn, hostaddr="127.0.0.1", row_factory=dict_row, connect_timeout=4)
    return psycopg.connect(dsn, row_factory=dict_row, connect_timeout=4)


def require_owner(owner):
    if finpilot_env("BANK_PROFILE") == "personal":
        expected = finpilot_env("BANK_PERSONAL_OWNER", "")
        if not re.fullmatch(r"[0-9a-f]{64}", expected):
            raise HTTPException(503)
        if not hmac.compare_digest(owner, expected):
            raise HTTPException(403)


@contextmanager
def fence(owner, *, cleanup=False, webhook=False, allow_unbound=False):
    require_owner(owner)
    with connection("BANK_CONTROL_DATABASE_URL") as authority:
        authority.execute("SET LOCAL lock_timeout='5s'")
        authority.execute("SELECT pg_advisory_xact_lock_shared(hashtextextended(%s,0))", (owner,))
        personal = finpilot_env("BANK_PROFILE") == "personal"
        columns = "generation,bank_closing,bank_store,bank_profile,bank_required" if personal else "generation,bank_closing"
        gate = authority.execute(f"SELECT {columns} FROM las_bank_access WHERE subject=%s", (owner,)).fetchone()
        if not gate or (not webhook and gate["generation"] != generation_header.get()):
            raise HTTPException(409)
        if bool(gate["bank_closing"]) != cleanup:
            raise HTTPException(409)
        if personal:
            if allow_unbound and (cleanup or not gate["bank_required"]) and gate["bank_store"] is None and gate["bank_profile"] is None:
                yield False
                return
            if (not gate["bank_required"] or gate["bank_profile"] != "personal"
                    or str(gate["bank_store"]) != finpilot_env("BANK_STORE_ID")):
                raise HTTPException(409)
        yield True


@contextmanager
def database(owner=None, snapshot=False):
    if owner is not None:
        require_owner(owner)
    with connection("BANK_DATABASE_URL") as db:
        if snapshot:
            db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ")
        db.execute("SET LOCAL lock_timeout='5s'")
        db.execute("SET LOCAL statement_timeout='12s'")
        role = db.execute("SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user").fetchone()
        if role["rolsuper"] or role["rolbypassrls"]:
            raise HTTPException(503)
        deployment = db.execute("SELECT profile,store_id FROM bank_deployment WHERE singleton").fetchone()
        if not deployment or deployment["profile"] != finpilot_env("BANK_PROFILE") or str(deployment["store_id"]) != finpilot_env("BANK_STORE_ID"):
            raise HTTPException(503)
        db.execute("SELECT set_config('las.profile', %s, true)", (deployment["profile"],))
        if owner:
            db.execute("SELECT set_config('las.owner', %s, true)", (owner,))
        yield db
