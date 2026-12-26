"""Pluggy integration with explicit personal read-only endpoints."""
import os
import re
import time
from decimal import Decimal
from typing import Literal
from urllib.parse import parse_qs, urlsplit
from uuid import UUID

import httpx
from pydantic import AwareDatetime, BaseModel, Field, TypeAdapter

transaction_date = TypeAdapter(AwareDatetime)


class Holding(BaseModel):
    id: UUID
    itemId: UUID
    name: str = Field(max_length=256)
    currencyCode: str = Field(pattern=r"^[A-Z]{3}$")
    balance: Decimal = Field(allow_inf_nan=False)


class Account(Holding):
    type: Literal["BANK", "CREDIT"]


class HoldingPage(BaseModel):
    page: int = Field(strict=True, ge=1)
    total: int = Field(strict=True, ge=0, le=5000)
    totalPages: int = Field(strict=True, ge=0, le=100)
    results: list[dict] = Field(max_length=500)


class Movement(BaseModel):
    id: UUID
    accountId: UUID
    description: str = Field(max_length=2048)
    category: str | None = None
    amount: Decimal = Field(allow_inf_nan=False)
    currencyCode: str = Field(pattern=r"^[A-Z]{3}$")
    date: AwareDatetime
    status: str


class MovementPage(BaseModel):
    results: list[Movement] = Field(max_length=500)
    next: str | None

    def cursor(self, account_id):
        if self.next is None:
            return None
        # Pluggy returns a query string. Never follow an upstream URL or change the requested account.
        query = parse_qs(urlsplit(self.next).query, keep_blank_values=True, strict_parsing=True)
        after = query.get("after", [])
        if not self.results or len(after) != 1 or not after[0].strip() or (
            "accountId" in query and query["accountId"] != [str(account_id)]
        ):
            raise ValueError("Invalid transaction cursor")
        return after[0]


class Provider:
    def __init__(self, client: httpx.Client, *, personal=False):
        self.http = client
        self.personal = personal
        self.deadline = time.monotonic() + 20

    def request(self, method, path, **kwargs):
        if self.personal and not (
            (method == "POST" and path == "/auth")
            or (method == "GET" and (path in {"/accounts", "/v2/transactions", "/investments"}
                                    or re.fullmatch(r"/items/[0-9a-f-]{36}", path)))
        ):
            raise ValueError("Invalid personal provider operation")
        attempts = 3 if method == "GET" else 1
        for attempt in range(attempts):
            remaining = self.deadline - time.monotonic()
            if remaining <= 0:
                raise httpx.TimeoutException("Provider deadline reached")
            try:
                res = self.http.request(method, path, timeout=min(5, remaining), **kwargs)
                res.raise_for_status()
                return res.json(parse_float=Decimal) if res.content else None
            except httpx.HTTPStatusError as exc:
                if attempt + 1 == attempts or exc.response.status_code not in {429, 500, 502, 503, 504}:
                    raise
                delay = 0.15 * 2**attempt
                headers = ["Retry-After"]
                if exc.response.status_code == 429:
                    headers.append("RateLimit-Reset")
                for header in headers:
                    wait = exc.response.headers.get(header)
                    if wait is not None:
                        if wait not in {"0", "1"}:
                            raise
                        delay = max(delay, int(wait))
            except (httpx.TimeoutException, httpx.NetworkError):
                if attempt + 1 == attempts:
                    raise
                delay = 0.15 * 2**attempt
            if time.monotonic() + delay >= self.deadline:
                raise httpx.TimeoutException("Provider deadline reached")
            time.sleep(delay)

    def authenticate(self):
        data = self.request("POST", "/auth", json={
            "clientId": os.environ["PLUGGY_CLIENT_ID"],
            "clientSecret": os.environ["PLUGGY_CLIENT_SECRET"],
        })
        self.http.headers["X-API-KEY"] = data["apiKey"]

    def token(self, reference):
        connectors = []
        for raw in os.environ["PLUGGY_SANDBOX_CONNECTORS"].split(","):
            connector_id = int(raw)
            if connector_id == 200:
                raise ValueError("Personal connector forbidden in sandbox")
            connector = self.request("GET", f"/connectors/{connector_id}")
            if connector["id"] != connector_id or connector["isSandbox"] is not True or connector["isOpenFinance"] is not True:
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
        expected = None
        for page in range(1, 101):
            result = HoldingPage.model_validate(
                self.request("GET", path, params={"itemId": str(item_id), "page": page})
            )
            if expected is None:
                expected = (result.total, result.totalPages)
            if result.page != page or expected != (result.total, result.totalPages):
                raise ValueError("Inconsistent holding pagination")
            if result.total == 0 and result.totalPages <= 1 and not result.results:
                return {}
            if not result.results or page > result.totalPages:
                raise ValueError("Incomplete holding page")
            for record in result.results:
                holding = model.model_validate(record)
                if holding.itemId != item_id:
                    raise ValueError("Invalid holding ownership")
                if holding.id in records:
                    raise ValueError("Duplicate holding")
                records[holding.id] = holding.model_dump(mode="json")
            if len(records) > result.total or (page == result.totalPages and len(records) != result.total):
                raise ValueError("Inconsistent holding count")
            if page == result.totalPages:
                return records
        raise ValueError("Holding page limit")

    def snapshot(self, item_id, products=()):
        accounts = self.holdings("/accounts", item_id, Account)
        investments = self.holdings("/investments", item_id, Holding) if "INVESTMENTS" in products else {}
        movements = {}

        for account_id in sorted(accounts):
            params = {"accountId": str(account_id)}
            seen = set()
            for _ in range(100):
                result = MovementPage.model_validate(self.request("GET", "/v2/transactions", params=params))
                for txn in result.results:
                    if txn.accountId != account_id:
                        raise ValueError("Invalid transaction ownership")
                    movement = txn.model_dump(mode="json")
                    if txn.id in movements and movements[txn.id] != movement:
                        raise ValueError("Invalid duplicate transaction")
                    movements[txn.id] = movement
                    if len(movements) > 100_000:
                        raise ValueError("Transaction count limit")
                cursor = result.cursor(account_id)
                if cursor is None:
                    break
                if cursor in seen:
                    raise ValueError("Repeated cursor")
                seen.add(cursor)
                params["after"] = cursor
            else:
                raise ValueError("Transaction page limit")
        ordered_movements = sorted(movements.values(),
                                   key=lambda row: (transaction_date.validate_python(row["date"]), row["id"]),
                                   reverse=True)
        return {"accounts": [accounts[key] for key in sorted(accounts)], "transactions": ordered_movements,
                "investments": [investments[key] for key in sorted(investments)]}
