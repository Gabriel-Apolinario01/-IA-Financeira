"use client";

import { useState } from "react";
import { formatMoney } from "@/lib/finance";
import { candidates, linked, reviewSummary, suggestCategory } from "@/lib/reconciliation";
import { CATEGORIES, type FinanceState } from "@/lib/types";
import type { BankView, Movement } from "./bank-view";

export function ReviewPanel({ row, state, bank, close }: {
  row: Movement; state: FinanceState; bank: BankView; close: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [category, setCategory] = useState(row.review?.category ?? suggestCategory(row));
  const matches = candidates(row, state.transactions);
  const selected = matches.find(t => linked(row, t));
  const used = new Set(bank.transactions.map(t => t.review?.localId));
  const labels = { transfer: "Transferência própria", invoice: "Pagamento de fatura", individual: "Movimento independente",
    match: selected ? "Vinculado a " + selected.description : "O lançamento mudou. Revise o vínculo." };
  async function save(kind: "individual" | "match" | "invoice" | "transfer" | "clear", localId?: string) {
    if (busy || !bank.generation || !row.version) return;
    setBusy(true);
    const [reference, movement] = row.key.split(":");
    try {
      const response = await fetch("/api/banking", { method: "POST", redirect: "error", cache: "no-store",
        headers: { "Content-Type": "application/json", "x-las-generation": bank.generation },
        body: JSON.stringify({ action: "review", reference, movement, version: row.version, kind, localId,
          category: kind === "individual" && row.amount < 0 ? category : undefined }) });
      if (!response.ok || !(await response.json()).ok) throw Error();
      close();
      bank.retry();
    } catch { setFailed(true); }
    finally { setBusy(false); }
  }
  if (!row.version || row.amount === 0) return null;
  return <section className="fp-reconcile" aria-label="Conciliação">
    <h3>Conciliação</h3>
    {failed ? <p role="alert">Não foi possível confirmar. <button className="text-link" onClick={() => { close(); bank.retry(); }}>Atualizar histórico</button></p>
      : row.review ? <>
        <p>{labels[row.review.kind]}{row.review.category && " · " + CATEGORIES.find(c => c.id === row.review?.category)?.label}</p>
        <button className="text-link" disabled={busy} onClick={() => void save("clear")}>Desfazer revisão</button>
      </> : <>
        {!!matches.length && <p>Mesma data e valor. É o mesmo lançamento?</p>}
        {matches.map(t => <button key={t.id} disabled={busy || used.has(t.id)} className="button secondary" onClick={() => void save("match", t.id)}>
          {used.has(t.id) ? "Já vinculado" : "Vincular"} · {t.description} · {t.origin ? "Extrato" : t.id.startsWith("doc_") ? "Documento" : "Manual"}
        </button>)}
        <details>
          <summary>Classificar separadamente</summary>
          <p>Somente movimentos independentes aparecem como valores adicionais. Não inclua novamente um gasto já registrado.</p>
          {row.amount < 0 && <label>Categoria sugerida
            <select value={category} onChange={event => setCategory(event.target.value)}>
              {CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select></label>}
          <div className="fp-bank-tools">
            <button className="button secondary" disabled={busy} onClick={() => void save("transfer")}>Transferência própria</button>
            <button className="button secondary" disabled={busy} onClick={() => void save("invoice")}>Pagamento de fatura</button>
            <button className="button primary" disabled={busy} onClick={() => void save("individual")}>{row.amount < 0 ? "Despesa" : "Receita"} independente</button>
          </div>
        </details>
      </>}
    {busy && <small role="status">Salvando revisão…</small>}
  </section>;
}

export function BankPlanning({ bank, state, month, review }: {
  bank: BankView; state: FinanceState; month: string; review: () => void;
}) {
  if (bank.status !== "ready" || bank.partial) return null;
  const data = reviewSummary(bank.transactions, state.transactions, month);
  if (!data.count) return null;
  return <details className="fp-panel fp-reconcile">
    <summary>{bank.label} · {data.pending ? data.pending + " a revisar" : "Movimentos revisados"}</summary>
    <p>{data.matched} vinculados a registros existentes · {data.excluded} transferências ou faturas</p>
    {data.extra > 0 && <p>Além dos seus registros, você confirmou {formatMoney(data.income)} de receitas e {formatMoney(data.expense)} de despesas.
      Diferença adicional de {formatMoney(data.income - data.expense)}. Sem alterar o orçamento ou os aportes das metas.</p>}
    <button className="text-link" onClick={review}>Revisar movimentos</button>
  </details>;
}
