import assert from "node:assert/strict";
import test from "node:test";
import { demoState, emptyState } from "../lib/demo";
import { monthMetrics } from "../lib/finance";
import { bankTotals, budgetTotals, byCategory, isBudgetRecord, percent, timeline } from "../components/finpilot/overview-data";

const month = "2026-12";
const today = month + "-12";
const missing = { income: null, expense: null, result: null };

test("o acumulado diário termina nos totais do motor e exclui compromissos futuros", () => {
  const state = demoState(month);
  const metrics = monthMetrics(state, month);
  assert.equal(metrics.pendingExpenses, 15000);
  const totals = budgetTotals(metrics, true);
  assert.deepEqual(totals, { income: 300000, expense: 270000, result: 30000 });
  assert.equal(percent(metrics.expenses / metrics.income), "90%");
  assert.deepEqual(timeline(state, month, null, "days", today).at(-1), { label: "12", ...totals });
  const months = timeline(state, month, null, "months");
  assert.equal(months.length, 6);
  assert.deepEqual(months.at(-1), { label: "dez", ...totals });
  assert.deepEqual(months.at(-2), { label: "nov", ...missing });
  assert.deepEqual(timeline(state, "2027-01", null, "days", today), []);
});

test("receita não informada é diferente de receita zero confirmada", () => {
  const state = emptyState();
  assert.deepEqual(budgetTotals(monthMetrics(state, month), false), missing);
  state.transactions = demoState(month).transactions.filter(t => t.id === "demo-mercado");
  const days = () => timeline(state, month, null, "days", today);
  assert.deepEqual(days().at(-1), { label: "12", ...missing, expense: 80000 });
  assert.deepEqual(budgetTotals(monthMetrics(state, month), true), { ...missing, expense: 80000 });
  state.profile.confirmedNoIncomeMonths.push(month);
  assert.deepEqual(days().at(-1), { label: "12", income: 0, expense: 80000, result: -80000 });
});

test("estorno vinculado reduz o gasto da categoria original e transferência não gera consumo", () => {
  const state = demoState(month);
  const item = state.transactions.find(t => t.id === "demo-mercado")!;
  state.transactions.push(
    { ...item, id: "t", nature: "transfer", amount: 4500 },
    { ...item, id: "e", nature: "refund", refundOf: item.id, category: "outros", amount: 1000, type: "income" },
  );
  const metrics = monthMetrics(state, month);
  assert.equal(byCategory(null, metrics.categoryExpenses).find(c => c.id === item.category)?.cents, 79000);
  assert.equal(timeline(state, month, null, "days", today).at(-1)?.expense, 269000);
});

test("movimentos apenas de caixa e despesas sem classificação não simulam orçamento zerado", () => {
  const state = demoState(month);
  const item = state.transactions[0];
  state.transactions = [{ ...item, nature: "transfer" }, { ...item, id: "pendente", nature: "unidentified" }];
  assert.deepEqual(budgetTotals(monthMetrics(state, month), state.transactions.some(isBudgetRecord)), missing);
  assert.deepEqual(timeline(state, month, null, "days", today).at(-1), { label: "12", ...missing });
  assert.deepEqual(timeline(state, month, null, "months").at(-1), { label: "dez", ...missing });
});

test("fluxo bancário e categorias nunca acrescentam o orçamento ao extrato", () => {
  const state = demoState(month);
  const tx = { key: "a", account: "Teste", accountKey: "1", institution: "Simulado",
    amount: -2530, date: month + "-03", description: "Compra", category: "Supermarket" };
  const bank = [tx, { ...tx, key: "b", amount: 3000 }];
  const totals = { income: 3000, expense: 2530, result: 470 };
  assert.deepEqual(bankTotals([]), missing);
  assert.deepEqual(bankTotals(bank), totals);
  const points = timeline(state, month, bank, "days", today);
  assert.deepEqual(points[0], { label: "01", ...missing });
  assert.deepEqual(points.at(-1), { label: "12", ...totals });
  assert.deepEqual(timeline(state, month, bank, "months").at(-1), { label: "dez", ...totals });
  assert.deepEqual(byCategory(bank, monthMetrics(state, month).categoryExpenses),
    [{ id: "Supermarket", label: "Supermercado", cents: 2530 }]);
});
