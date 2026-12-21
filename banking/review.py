"""Private annotations live only inside the encrypted snapshot; never change provider facts."""
from decimal import Decimal
from hashlib import sha256
from typing import Literal
from uuid import UUID

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field


class Review(BaseModel):
    model_config = ConfigDict(extra="forbid")
    reference: UUID
    movement: UUID
    version: str = Field(pattern=r"^[0-9a-f]{64}$")
    kind: Literal["match", "individual", "transfer", "invoice", "clear"]
    localId: str | None = Field(default=None, min_length=1, max_length=160)
    date: str | None = None
    cents: int | None = Field(default=None, strict=True)
    category: str | None = Field(default=None, max_length=32, pattern=r"^[a-z]+$")


def snapshot_version(row):
    return sha256(bytes(row["ciphertext"])).hexdigest()


def retain_reviews(previous, current):
    reviewed = previous.get("reviews", {})
    old = {tx["id"]: tx for tx in previous["transactions"] if tx["id"] in reviewed}
    valid = {tx["id"]: reviewed[tx["id"]] for tx in current["transactions"] if old.get(tx["id"]) == tx}
    if valid:
        current["reviews"] = valid


def apply_review(snapshot, body):
    key = str(body.movement)
    tx = next((t for t in snapshot["transactions"] if t["id"] == key), None)
    if not tx or tx["status"] != "POSTED" or tx["currencyCode"] != "BRL" or not any(
        a["id"] == tx["accountId"] and a["type"] == "BANK" and a["currencyCode"] == "BRL"
        for a in snapshot["accounts"]
    ):
        raise HTTPException(409)
    decisions = snapshot.setdefault("reviews", {})
    if body.kind == "clear":
        decisions.pop(key, None)
        return
    amount = Decimal(tx["amount"]) * 100
    if not amount or amount != int(amount) or abs(amount) > 9007199254740991:
        raise HTTPException(409)
    decision = {"kind": body.kind}
    if body.kind == "match":
        if not body.localId or body.date != tx["date"][:10] or body.cents != amount:
            raise HTTPException(409)
        decision["localId"] = body.localId
    elif body.kind == "individual" and body.category:
        decision["category"] = body.category
    decisions[key] = decision
