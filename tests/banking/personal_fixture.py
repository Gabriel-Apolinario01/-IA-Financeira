"""Substitute only the Pluggy HTTP transport in the loopback test server."""
import json
import os
from pathlib import Path

import httpx

from banking import service
from banking.environment import required_env

app = service.app
item = os.environ["PLUGGY_PERSONAL_ITEMS"]
account = "20000000-0000-4000-8000-000000000001"
investment = "20000000-0000-4000-8000-000000000002"
api_key = "fixture-api-key"
provider_log = Path(required_env("PERSONAL_PROVIDER_LOG"))
scenario = Path(required_env("PERSONAL_SCENARIO"))


def record(label):
    with provider_log.open("a", encoding="ascii") as stream:
        stream.write(label + "\n")


def unexpected():
    record("unexpected")
    return httpx.Response(400)


def pluggy(request):
    url = request.url
    if url.scheme != "https" or url.host != "api.pluggy.ai" or url.port is not None:
        return unexpected()
    if request.method == "POST" and url.path == "/auth" and not url.query:
        if json.loads(request.content) != {"clientId": "fixture-id", "clientSecret": "fixture-secret"}:
            return unexpected()
        record("auth")
        return httpx.Response(200, json={"apiKey": api_key})
    if request.method != "GET" or request.headers.get("X-API-KEY") != api_key:
        return unexpected()
    state = scenario.read_text(encoding="ascii")
    if state not in ("initial", "updated", "revoked"):
        return unexpected()
    if url.path == f"/items/{item}" and not url.query:
        record("item")
        return httpx.Response(200, json={
            "id": item, "status": "UPDATED", "products": ["ACCOUNTS", "TRANSACTIONS", "INVESTMENTS"],
            "executionStatus": "USER_AUTHORIZATION_REVOKED" if state == "revoked" else "SUCCESS",
            "connector": {"id": 200, "isSandbox": False, "name": "Instituição Pessoal Fictícia"},
            "consentExpiresAt": "2099-01-01T00:00:00Z",
        })
    if state == "revoked":
        return unexpected()
    params = sorted(url.params.multi_items())
    if url.path == "/accounts" and params == [("itemId", item), ("page", "1")]:
        record("accounts")
        results = [{"id": account, "itemId": item, "name": "Conta fictícia",
                    "currencyCode": "BRL", "balance": "229.10" if state == "updated" else "125.40", "type": "BANK"}]
    elif url.path == "/investments" and params == [("itemId", item), ("page", "1")]:
        record("investments")
        results = [{"id": investment, "itemId": item, "name": "Investimento fictício",
                    "currencyCode": "BRL", "balance": "300.00"}]
    elif url.path == "/v2/transactions" and params in ([("accountId", account)], [("accountId", account), ("after", "cursor2")]):
        page = "2" if "after" in url.params else "1"
        record("transactions:" + page)
        next_url = f"?accountId={account}&after=cursor2" if page == "1" else None
        return httpx.Response(200, json={"next": next_url, "results": [{
            "id": f"20000000-0000-4000-8000-00000000001{page}", "accountId": account,
            "description": "Movimento fictício " + page, "currencyCode": "BRL", "amount": "-25.30",
            "date": f"2026-12-0{page}T12:00:00Z", "status": "POSTED",
        }]})
    else:
        return unexpected()
    return httpx.Response(200, json={"page": 1, "total": len(results), "totalPages": 1, "results": results})


class FixtureClient(httpx.Client):
    def __init__(self, **kwargs):
        super().__init__(**kwargs, transport=httpx.MockTransport(pluggy))


# Keep the real provider adapter, FastAPI routes, and database code in use.
service.httpx.Client = FixtureClient
