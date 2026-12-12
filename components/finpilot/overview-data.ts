import { budgetEffect, endOfMonth, isValidMonth, monthMetrics, safeSum, todayISO } from "@/lib/finance";
import { CATEGORIES, type FinanceState, type Transaction } from "@/lib/types";
import type { BankView } from "./bank-view";

export type Point = {
  label: string;
  income: number | null;
  expense: number | null;
  result: number | null;
};
export type Slice = { id: string; label: string; cents: number };
export type Timeline = "days" | "months";
export type RecordFilter = { category?: string; status?: string; source?: "bank" };

export const percent = (value: number) =>
  value.toLocaleString("pt-BR", { maximumFractionDigits: 1, style: "percent" });

export function shiftMonth(month: string, delta: number) {
  const date = new Date(month + "-15T12:00:00");
  date.setMonth(date.getMonth() + delta);
  return String(date.getFullYear()) + "-" + String(date.getMonth() + 1).padStart(2, "0");
}

type Movement = { date: string; income: number; expense: number };
const noValue = { income: null, expense: null, result: null };

// The bank feed describes signed movements, not accounting categories.
// Never append these movements to the user's budget or imported records.
export function bankTotals(rows: BankView["transactions"]) {
  if (!rows.length) return noValue;
  const income = safeSum(rows.filter(t => t.amount > 0).map(t => t.amount));
  const expense = safeSum(rows.filter(t => t.amount < 0).map(t => -t.amount));
  return { income, expense, result: safeSum([income, -expense]) };
}

export function byCategory(bank: BankView["transactions"] | null, expenses: Record<string, number>) {
  if (bank === null) {
    return CATEGORIES.map(c => ({ id: c.id, label: c.label, cents: expenses[c.id] ?? 0 }))
      .filter(c => c.cents !== 0).sort((a, b) => b.cents - a.cents);
  }
  const totals = new Map<string, number>();
  for (const { amount, category } of bank) {
    if (amount >= 0) continue;
    const label = category || "Sem categoria";
    totals.set(label, safeSum([totals.get(label) ?? 0, -amount]));
  }
  return Array.from(totals, ([id, cents]) => ({
    id, label: id === "Supermarket" ? "Supermercado" : id, cents,
  })).sort((a, b) => b.cents - a.cents);
}

// Cash-only events and unresolved imports do not establish a monthly budget.
export function isBudgetRecord(t: Transaction) {
  const nature = t.nature ?? t.type;
  return t.status === "realized" && (nature === "income" || nature === "expense" || (nature === "refund" && !!t.refundOf));
}

export function budgetTotals(metrics: ReturnType<typeof monthMetrics>, hasRecords: boolean) {
  if (!hasRecords && metrics.incomplete) return noValue;
  return {
    income: metrics.incomplete ? null : metrics.income,
    expense: hasRecords ? metrics.expenses : null,
    result: metrics.incomplete || !hasRecords ? null : metrics.result,
  };
}

export function timeline(state: FinanceState, month: string, bank: BankView["transactions"] | null, range: Timeline, today = todayISO()): Point[] {
  if (range === "months") {
    return Array.from({ length: 6 }, (_, i) => shiftMonth(month, i - 5)).filter(isValidMonth).map(period => {
      const label = new Date(period + "-15T12:00:00").toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
      const point = bank === null
        ? budgetTotals(monthMetrics(state, period), state.transactions.some(t => t.date.startsWith(period) && isBudgetRecord(t)))
        : bankTotals(bank.filter(t => t.date.startsWith(period)));
      return { label, ...point };
    });
  }
  const last = today < endOfMonth(month) ? today : endOfMonth(month);
  if (!last.startsWith(month)) return [];
  const rows: Movement[] = bank === null
    ? state.transactions.filter(t => isBudgetRecord(t) && t.date.startsWith(month)).map(t => {
      const effect = budgetEffect(state, t);
      return { date: t.date, income: effect.income, expense: effect.expenses };
    })
    : bank.filter(t => t.date.startsWith(month)).map(t => ({
      date: t.date, income: Math.max(t.amount, 0), expense: Math.max(-t.amount, 0),
    }));
  const daily = new Map<string, Movement[]>();
  for (const row of rows) {
    const day = row.date.slice(8);
    if (!daily.has(day)) daily.set(day, []);
    daily.get(day)!.push(row);
  }

  let seen = false;
  let hasIncome = bank !== null || state.profile.confirmedNoIncomeMonths.includes(month);
  let income = 0;
  let expense = 0;
  return Array.from({ length: Number(last.slice(8)) }, (_, index) => {
    const label = String(index + 1).padStart(2, "0");
    for (const row of daily.get(label) ?? []) {
      seen = true;
      if (row.income > 0) hasIncome = true;
      income = safeSum([income, row.income]);
      expense = safeSum([expense, row.expense]);
    }
    return seen
      ? { label, income: hasIncome ? income : null, expense, result: hasIncome ? safeSum([income, -expense]) : null }
      : { label, ...noValue };
  });
}
