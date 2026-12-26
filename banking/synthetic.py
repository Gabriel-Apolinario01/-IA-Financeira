"""Deterministic read-only fixture. No network client or external credentials."""
from uuid import NAMESPACE_URL, uuid5


class SyntheticProvider:
    def token(self, reference):
        return {"item": str(reference)}

    def request(self, method, path):
        item = path.split("/")[-1]
        if method == "DELETE":
            return None
        return {"id": item, "clientUserId": item, "status": "UPDATED", "executionStatus": "SUCCESS",
                "connector": {"id": 123, "name": "Instituição de teste FinPilot", "isSandbox": True, "isOpenFinance": True}}

    def snapshot(self, item, products=()):
        account = str(uuid5(NAMESPACE_URL, str(item) + "/account"))
        return {"accounts": [{"id": account, "itemId": str(item), "type": "BANK", "name": "Conta fictícia",
                              "balance": "100.25", "currencyCode": "BRL"}],
                "transactions": [{"id": str(uuid5(NAMESPACE_URL, str(item) + "/movement")), "accountId": account,
                                  "description": "Compra fictícia", "category": "Supermarket", "amount": "-25.30",
                                  "currencyCode": "BRL", "date": "2026-12-03T00:00:00Z", "status": "POSTED"}],
                "investments": []}
