"use client";

import { useState } from "react";
import { CheckCircle2, Info, Plus, SlidersHorizontal, Target, X } from "lucide-react";
import { uid } from "@/lib/client-store";
import { estimateSaving, formatMoney, monthMetrics, savingSuggestions } from "@/lib/finance";
import { CATEGORIES, type FinanceState } from "@/lib/types";
import type { DialogSpec } from "../finance-dialog";
import { byCategory, percent, shiftMonth } from "./overview-data";
import { Feedback } from "./ui";

type Props = {
  state: FinanceState;
  month: string;
  pending: boolean;
  open: (spec: DialogSpec) => void;
  save: (type: string, payload: Record<string, unknown>) => void;
  plan: (tab: "budget" | "debts") => void;
};

const label = (id: string) => CATEGORIES.find(item => item.id === id)?.label ?? id;

export function Savings(props: Props) {
  return <MonthSavings key={props.month} {...props} />;
}

function MonthSavings({ state, month, pending, open, save, plan }: Props) {
  const metrics = monthMetrics(state, month);
  const previous = month > "1900-01" ? monthMetrics(state, shiftMonth(month, -1)) : null;
  const ranking = byCategory(null, metrics.categoryExpenses).slice(0, 4);
  const options = savingSuggestions(state, month);
  const [category, select] = useState("");
  const [draft, change] = useState<Record<string, number>>({});
  const selected = options.find(item => item.category === category) ?? options[0];
  const saved = state.savingActions.filter(item => item.month === month);
  const existing = saved.find(item => item.category === selected?.category);
  const reduction = selected ? draft[selected.category] ?? existing?.reductionPercent ?? selected.reductionPercent : 0;
  const estimate = selected ? estimateSaving(selected.baseAmount, reduction) : 0;
  const annual = estimate * 12;

  return <div className="fp-savings">
    <section className="fp-savings-summary" data-tour="savings-intro">
      <div><h2>Despesas realizadas</h2>
        <strong>{metrics.expenses > 0 ? formatMoney(metrics.expenses) : "Sem gastos registrados"}</strong>
        {metrics.expenses > 0 && previous && previous.expenses > 0 &&
          <p>Mês anterior · {formatMoney(previous.expenses)}</p>}
      </div>
      <div><h2>Parcela da renda</h2>
        <strong>{metrics.commitment.percent !== null ? percent(metrics.commitment.percent / 100)
          : metrics.incomplete ? "Renda não informada" : "Sem renda"}</strong>
        <p>Orçamento do mês, sem contas conectadas.</p>
      </div>
    </section>
    {metrics.incomplete ? <div className="notice warning"><Info size={18} />Análise parcial. Registre uma receita ou confirme o mês sem renda na Visão geral.</div>
      : metrics.result < 0 && <div className="notice error"><Info size={18} />Déficit de {formatMoney(-metrics.result)}. Confira seus compromissos antes de poupar.</div>}
    {metrics.pendingReview > 0 && <div className="notice warning"><Info size={18} />Há lançamentos pendentes de classificação que podem mudar esta análise.</div>}
    <div className="fp-savings-grid">
      <section className="card">
        <h2><SlidersHorizontal size={19} />Simular uma redução</h2>
        {selected ? <>
          <div className="fp-savings-picks" role="group" aria-label="Categorias para simular">
            {options.map(item => <button key={item.id} aria-pressed={selected.id === item.id}
              onClick={() => select(item.category)}>{label(item.category)}</button>)}
          </div>
          {selected.id.startsWith("review-") && <p>{selected.reason}</p>}
          <label className="fp-savings-slider">
            <span>Cenário de redução <strong>{reduction}%</strong></span>
            <input type="range" min={0} max={100} step={1} value={reduction} aria-valuetext={reduction + "%"}
              onChange={event => change({ ...draft, [selected.category]: Number(event.target.value) })} />
          </label>
          <div className="fp-savings-impact" aria-live="polite" aria-atomic="true">
            <div>Economia estimada<strong>{formatMoney(estimate)}</strong>
              <small>{formatMoney(selected.baseAmount)} × {reduction}%</small></div>
            {Number.isSafeInteger(annual) && <div>Em 12 meses<strong>{formatMoney(annual)}</strong>
              <small>Se repetir a redução mensal</small></div>}
          </div>
          <p>A redução é opcional. Confira gastos essenciais. Salvar a simulação não altera seus lançamentos.</p>
          <button className="button primary" disabled={pending} onClick={() => save("savingAction.save", {
            id: existing?.id ?? uid(), month, category: selected.category, reductionPercent: reduction,
            baseAmount: selected.baseAmount, estimatedSaving: estimate,
          })}>{existing ? "Atualizar cenário" : "Salvar cenário"}</button>
        </> : <Feedback kind="empty" title="Sem sugestões para este mês"
          text="Não há despesas elegíveis para simulação. Você ainda pode registrar gastos ou planejar uma meta.">
          <button className="button secondary" onClick={() => open({ kind: "transaction" })}><Plus size={16} />Adicionar lançamento</button>
        </Feedback>}
      </section>
      <section className="card fp-savings-ranking">
        <h2>Maiores gastos</h2>
        {metrics.expenses > 0 ? <ol>{ranking.map(item => <li key={item.id}>
          <div><span>{item.label} · {percent(item.cents / metrics.expenses)}</span><strong>{formatMoney(item.cents)}</strong></div>
          <div aria-hidden="true"><span style={{ width: item.cents / metrics.expenses * 100 + "%" }} /></div>
        </li>)}</ol> : <p>As principais categorias aparecem após o registro de despesas.</p>}
        <div className="fp-savings-links">
          <button className="button secondary" onClick={() => plan("budget")}>Ver orçamento</button>
          <button className="button secondary" onClick={() => plan("debts")}>Ver dívidas</button>
        </div>
      </section>
    </div>
    <section className="card fp-savings-saved">
      <header><h2>Cenários salvos</h2>
        <button className="button secondary" onClick={() => open({ kind: "goal" })}><Target size={17} />Planejar uma meta</button>
      </header>
      {!saved.length && <p>Salve um cenário para comparar a estimativa com seus gastos no fim do mês.</p>}
      {saved.map(item => <div key={item.id}>
        <CheckCircle2 size={20} />
        <div><strong>{label(item.category)}</strong>
          <p>{item.reductionPercent}% sobre {formatMoney(item.baseAmount)} na data da escolha</p></div>
        <strong>{formatMoney(item.estimatedSaving)} estimados</strong>
        <button className="icon-button" aria-label={`Remover cenário de ${label(item.category)}`}
          onClick={() => save("savingAction.delete", { id: item.id })} disabled={pending}><X size={18} /></button>
      </div>)}
    </section>
  </div>;
}
