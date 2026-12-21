"""Fixed operations for the educational assistant. No model has database access."""
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field


class Permissions(BaseModel):
    education: bool = False
    totals: bool = False
    details: bool = False
    external: bool = False
    memory: bool = False


class InsightRequest(BaseModel):
    month: str = Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
    operation: Literal["education", "totals", "details"]


def insight(connections, query):
    debit, credit, food, count = Decimal(0), Decimal(0), Decimal(0), 0
    for connection in connections:
        accounts = {a["id"] for a in connection["accounts"] if a["type"] == "BANK"}
        for txn in connection["transactions"]:
            if (txn["accountId"] not in accounts or txn["currencyCode"] != "BRL"
                    or txn["status"] != "POSTED" or not txn["date"].startswith(query.month)):
                continue
            amount = Decimal(txn["amount"])
            count += 1
            if amount >= 0:
                credit += amount
            else:
                debit -= amount
                decision = connection.get("reviews", {}).get(txn.get("id"), {})
                category = decision.get("category") if decision.get("kind") == "individual" else None
                if (category or txn["category"] or "").casefold() in {"alimentacao", "food and drinks", "groceries", "supermarket",
                                                         "alimentação", "restaurants", "supermercado"}:
                    food -= amount
    if not count:
        return "Sem movimentações confirmadas em BRL nas contas correntes e bancárias no período."
    def money(value):
        return "R$ " + format(value, ".2f").replace(".", ",")
    if query.operation == "details":
        return f"Débitos classificados como alimentação no período: {money(food)}."
    if query.operation == "totals":
        return f"Entradas de {money(credit)} e saídas de {money(debit)} em contas bancárias (BRL)."
    if debit > credit:
        return "Trilha de orçamento: confira as saídas do mês, separe compromissos recorrentes e planeje a próxima semana."
    return "Trilha de planejamento: revise as entradas e saídas, defina uma meta e acompanhe o progresso mensal."
