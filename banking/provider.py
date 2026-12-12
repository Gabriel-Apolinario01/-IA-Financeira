"""Pluggy read-only sandbox integration. Never forward raw provider records."""
import os
from datetime import datetime
from decimal import Decimal
from typing import Literal
from urllib.parse import parse_qs, urlsplit
from uuid import UUID

import httpx
from pydantic import BaseModel, Field, TypeAdapter


class Holding(BaseModel):
    id: UUID
    itemId: UUID
    name: str = Field(max_length=256)
    currencyCode: str = Field(pattern=r"^[A-Z]{3}$")
    balance: Decimal = Field(allow_inf_nan=False)


class Account(Holding):
    type: Literal["BANK", "CREDIT"]


class Movement(BaseModel):
    id: UUID
    accountId: UUID
    description: str = Field(max_length=2048)
    category: str | None = None
    amount: Decimal = Field(allow_inf_nan=False)
    currencyCode: str = Field(pattern=r"^[A-Z]{3}$")
    date: datetime
    status: str


class Provider:
    def __init__(self, client: httpx.Client):
        self.http = client

    def request(self, method, path, **kwargs):
        res = self.http.request(method, path, **kwargs)
        res.raise_for_status()
        return res.json() if res.content else None

    def authenticate(self):
        data = self.request("POST", "/auth", json={
            "clientId": os.environ["PLUGGY_CLIENT_ID"],
            "clientSecret": os.environ["PLUGGY_CLIENT_SECRET"],
        })
        self.http.headers["X-API-KEY"] = data["apiKey"]

    def token(self, reference):
        connectors = []
        for raw in os.environ["PLUGGY_SANDBOX_CONNECTORS"].split(","):
            connector = self.request("GET", f"/connectors/{int(raw)}")
            if connector["isSandbox"] is not True or connector["isOpenFinance"] is not True:
                raise ValueError("Invalid sandbox connector")
            connectors.append(connector["id"])
        data = self.request("POST", "/connect_token", json={"options": {
            "clientUserId": str(reference), "products": ["ACCOUNTS", "TRANSACTIONS", "CREDIT_CARDS", "INVESTMENTS"],
        }})
        return {"token": data["accessToken"], "connectors": connectors}

    def reconcile_unattached(self, reference):
        # A token has expired. Delete only items verified against this opaque reference.
        # Fetch the first page again after deletion so no cursor can skip a removed item.
        for _ in range(100):
            page = self.request("GET", "/v2/items", params={"clientUserId": str(reference)})
            if not isinstance(page.get("results"), list) or "next" not in page:
                raise ValueError("Incomplete item inventory")
            if not page["results"]:
                if page["next"] is not None:
                    raise ValueError("Incomplete item inventory")
                return
            for item in page["results"]:
                if item.get("clientUserId") != str(reference):
                    raise ValueError("Invalid item ownership")
                self.request("DELETE", f"/items/{UUID(item['id'])}")
        raise ValueError("Item reconciliation limit")

    def holdings(self, path, item_id, model):
        records = {}
        for page in range(1, 101):
            result = self.request("GET", path, params={"itemId": str(item_id), "page": page})
            for record in result["results"]:
                holding = model.model_validate(record)
                if holding.itemId != item_id:
                    raise ValueError("Invalid holding ownership")
                records[holding.id] = holding.model_dump(mode="json")
            if page >= int(result["totalPages"]):
                return records
        raise ValueError("Holding page limit")

    def snapshot(self, item_id, products=()):
        accounts = self.holdings("/accounts", item_id, Account)
        investments = self.holdings("/investments", item_id, Holding) if "INVESTMENTS" in products else {}
        movements = {}

        for account_id in accounts:
            params = {"accountId": str(account_id)}
            for _ in range(100):
                result = self.request("GET", "/v2/transactions", params=params)
                for txn in TypeAdapter(list[Movement]).validate_python(result["results"]):
                    if txn.accountId != account_id:
                        raise ValueError("Invalid transaction ownership")
                    movements[txn.id] = txn.model_dump(mode="json")
                if result["next"] is None:
                    break
                cursor = parse_qs(urlsplit(result["next"]).query)["after"][0]
                if params.get("after") == cursor:
                    raise ValueError("Repeated cursor")
                params["after"] = cursor
            else:
                raise ValueError("Transaction page limit")
        return {"accounts": list(accounts.values()), "transactions": list(movements.values()),
                "investments": list(investments.values())}
