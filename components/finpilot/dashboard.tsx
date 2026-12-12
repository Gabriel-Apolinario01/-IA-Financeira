"use client";

import { useState, type ReactNode } from "react";
import {
  ArrowRight, BookOpen, CalendarDays, Check, ChevronRight, Landmark, Lightbulb,
  Plus, Target, TrendingDown, Wallet,
} from "lucide-react";
import { formatMoney, goalProgress, monthMetrics, todayISO } from "@/lib/finance";
import { CATEGORIES, type FinanceState, type Goal, type Transaction } from "@/lib/types";
import { CategoryIcon } from "./ledger";
import type { BankView } from "./bank-view";
import { MonthIndicators } from "./month-indicators";
import { Categories, Evolution } from "./overview-charts";
import { bankTotals, budgetTotals, byCategory, isBudgetRecord, percent, type RecordFilter } from "./overview-data";

type Props = {
  state: FinanceState; month: string; bank: BankView; demo: boolean; pending: boolean;
  navigate: (view: "learn" | "accounts" | "goals" | "savings") => void;
  records: (filter?: RecordFilter) => void;
  confirmIncome: () => void;
  realize: (tx: Transaction) => void;
  goal: (goal?: Goal) => void;
  analysis: ReactNode;
};

const date = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");
const compactDate = (iso: string) => date(iso).slice(0, 5);
const display = (n: number | null) => n === null ? "—" : formatMoney(n);

function PanelHead({ title, action, onClick }: { title: string; action: string; onClick: () => void }) {
  return <header><h2>{title}</h2><button className="fp-more" onClick={onClick}>{action}<ChevronRight size={15} /></button></header>;
}

function AccountList({ bank, go }: { bank: BankView; go: () => void }) {
  return <section className="fp-panel fp-positions">
    <PanelHead title="Minhas contas" action={bank.accounts.length ? "Gerenciar" : "Ver contas"} onClick={go} />
    {bank.accounts.length ? <ul>{bank.accounts.slice(0, 3).map(a => <li key={a.key}>
      <span className="fp-token"><Landmark size={18} /></span>
      <div><strong>{a.institution}</strong><small>{a.name} · Simulação de {date(a.updated)}</small></div>
      <b>{formatMoney(a.balance)}</b>
    </li>)}</ul> : bank.status === "error" ? <p role="status">Falha na consulta. <button className="fp-more" onClick={bank.retry}>Tentar novamente</button></p> :
      <div className="fp-position-empty"><span className="fp-token"><Landmark size={18} /></span>
        <p>{bank.status === "loading" ? "Consultando contas…" : bank.partial || bank.status === "unavailable" ?
          "Conexões indisponíveis no momento." : "Conecte uma conta de teste para acompanhar o saldo e os movimentos."}</p>
      </div>}
  </section>;
}

export function Dashboard({ state, month, bank, demo, pending, records, navigate, realize, goal, confirmIncome, analysis }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [source, setSource] = useState<"budget" | "bank" | null>(null);
  const metrics = monthMetrics(state, month);
  const local = state.transactions.filter(t => t.date.startsWith(month));
  const realized = local.filter(t => t.status === "realized").sort((a, b) => b.date.localeCompare(a.date));
  const future = local.filter(t => t.status === "planned").sort((a, b) => a.date.localeCompare(b.date));
  const accounts = () => navigate("accounts");
  const hasBank = bank.accounts.length > 0;
  const banking = hasBank && (source === "bank" || (source === null && !realized.length));
  const posted = bank.transactions.filter(t => t.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date));
  const totals = banking ? bankTotals(posted) : budgetTotals(metrics, realized.some(isBudgetRecord));
  const categories = byCategory(banking ? posted : null, metrics.categoryExpenses);
  const top = categories[0];
  const tied = top && categories[1]?.cents === top.cents;
  const incomeRatio = totals.income !== null && totals.income > 0 && totals.expense !== null && totals.expense >= 0
    ? percent(totals.expense / totals.income) : null;
  const active = state.goals.filter(g => !g.archived);
  const archived = state.goals.length - active.length;
  const recent = banking ? posted.slice(0, 5).map(tx => ({
    key: tx.key, description: tx.description, date: tx.date, amount: tx.amount,
    category: "bank", origin: tx.institution + " · Simulado",
  })) : realized.slice(0, 5).map(tx => ({
    key: tx.id, description: tx.description, date: tx.date, amount: tx.type === "income" ? tx.amount : -tx.amount,
    category: tx.category,
    origin: tx.origin ? tx.origin.account + " · Extrato" : tx.id.startsWith("doc_") ? "Documento" : demo && tx.id.startsWith("demo-") ? "Exemplo" : "Manual",
  }));
  const diagnostic = banking
    ? posted.length ? "Fluxo das movimentações confirmadas pelo banco simulado." : "Sem movimentos bancários neste mês."
    : incomeRatio ? "As despesas representam " + incomeRatio + " das receitas." :
      metrics.incomplete ? "Falta confirmar a receita do mês." : "Receita registrada de " + formatMoney(metrics.income) + ".";
  const openHistory = () => records(banking ? { source: "bank" } : {});
  return <div className="fp-overview">
    {hasBank && <div className="fp-source" role="group" aria-label="Origem dos indicadores e gráficos">
      <button aria-pressed={!banking} onClick={() => setSource("budget")}>Meus registros</button>
      <button aria-pressed={banking} onClick={() => setSource("bank")}>Banco simulado</button>
      <small>Totais separados por origem</small>
    </div>}
    {bank.partial && <p role="status" className="notice warning">Dados bancários parciais. Confira as conexões em Contas.</p>}
    <MonthIndicators totals={totals} bank={bank} banking={banking} expanded={expanded} toggle={() => setExpanded(!expanded)} accounts={accounts} />
    {expanded && <section id="fp-calculation" className="fp-panel fp-calc">
      <h2>Memória de cálculo</h2>
      <p>{banking ? "Entradas − saídas de contas bancárias em reais" : "Receitas − despesas, descontados os estornos vinculados"}</p>
      {totals.result !== null && <strong>{display(totals.income)} − {display(totals.expense)} = {display(totals.result)}</strong>}
      <p>O resultado do mês não é saldo disponível. O saldo mostra a última posição das contas simuladas, independente do mês selecionado.</p>
      {banking ? <p>Os movimentos bancários podem incluir transferências. Ficam fora do orçamento e das projeções.</p> :
        <>
          <p>O orçamento considera apenas registros manuais e importações confirmadas. Movimentações da conexão bancária não entram nessa soma.</p>
          <p>Movimentos de metas ficam separados. A projeção inclui as previsões e pode mudar.</p>
          {realized.length > 0 && <p>Caixa com transferências e faturas · Entradas {formatMoney(metrics.cashIncome)} · Saídas {formatMoney(metrics.cashExpenses)} · Diferença {formatMoney(metrics.cashResult)}</p>}
          {future.length > 0 && <p>Receitas previstas {formatMoney(metrics.pendingIncome)} · Despesas previstas {formatMoney(metrics.pendingExpenses)}
            {totals.result !== null && <> · Projeção {formatMoney(metrics.projection)}</>}</p>}
        </>}
    </section>}
    <section className="fp-summary" aria-label="Diagnóstico do mês">
      <Lightbulb size={18} />
      <p>{diagnostic} {top && top.cents > 0 && (tied
        ? <>Há um empate entre as maiores categorias de {banking ? "saídas" : "gastos"}.</>
        : <><strong>{top.label}</strong> é a maior categoria de {banking ? "saídas" : "gastos"}.</>)}</p>
      {banking ? <button className="fp-more" onClick={openHistory}>Ver movimentos <ChevronRight size={15} /></button> :
        metrics.incomplete ? <button className="fp-more" disabled={pending} onClick={confirmIncome}>Confirmar mês sem receita</button> :
        <button className="fp-more" onClick={() => navigate("savings")}>Ver sugestões <ChevronRight size={15} /></button>}
    </section>
    {!banking && metrics.result < 0 && !metrics.incomplete && <p className="notice error"><TrendingDown size={18} />
      As despesas superaram as receitas em {formatMoney(-metrics.result)}. Confira os compromissos antes de planejar novos aportes.</p>}
    {!banking && metrics.pendingReview > 0 && <p className="notice warning">{metrics.pendingReview} registro(s) sem classificação ou vínculo de estorno fora do orçamento. <button className="fp-more" onClick={() => records()}>Revisar</button></p>}
    <div className="fp-grid">
      <Evolution state={state} month={month} bank={banking ? bank.transactions : null} />
      <Categories slices={categories} total={totals.expense} bank={banking} filter={category => records({ category, source: banking ? "bank" : undefined })} />
      <section className="fp-panel fp-recent">
        <PanelHead title="Lançamentos recentes" action="Ver todos" onClick={openHistory} />
        {recent.length ? <ul>{recent.map(tx => <li key={tx.key}>
          {banking ? <span className="fp-token"><Landmark size={17} /></span> : <CategoryIcon id={tx.category} />}
          <div><strong>{tx.description}</strong><small>{tx.origin}</small></div>
          <time dateTime={tx.date}>{compactDate(tx.date)}</time>
          <b className={tx.amount > 0 ? "green-text" : undefined}>{tx.amount > 0 ? "+" : ""}{formatMoney(tx.amount)}</b>
        </li>)}</ul> : <p>Nenhum lançamento realizado neste mês.</p>}
      </section>
      <div className="fp-stack">
        <AccountList bank={bank} go={accounts} />
        <section className="fp-panel fp-goals">
          <PanelHead title="Metas ativas" action="Ver metas" onClick={() => navigate("goals")} />
          {active.slice(0, 2).map(g => {
            const progress = goalProgress(state, g.id, metrics.guardedAsOf);
            const pct = Math.round(progress.percent);
            return <div key={g.id} className="fp-goal">
              <div><Target size={17} /><strong>{g.name}</strong>
                <button className="fp-more" onClick={() => goal(g)} title="Registrar movimentação" aria-label={"Registrar movimentação em " + g.name}><Plus size={17} /></button></div>
              <progress aria-label={g.name} max="100" value={Math.min(100, pct)} />
              <div><small>{formatMoney(progress.balance)} de {formatMoney(g.target)}</small><b>{pct}%</b></div>
            </div>;
          })}
          {!active.length && <button className="fp-more" onClick={() => goal()}><Plus size={16} /> Criar meta</button>}
          {archived > 0 && <small>Arquivadas · {archived}</small>}
        </section>
      </div>
      <section className="fp-panel fp-due">
        <PanelHead title="Próximos compromissos" action="Ver previstos" onClick={() => records({ status: "planned" })} />
        {future.length ? <ul>{future.slice(0, 4).map(t => <li key={t.id}>
          <span className="fp-token"><CalendarDays size={17} /></span>
          <div><strong>{t.description}</strong><small>{compactDate(t.date)} · {t.date < todayISO() ? "Em atraso" : t.type === "income" ? "A receber" : "A pagar"} · {CATEGORIES.find(c => c.id === t.category)?.label}</small></div>
          <b>{t.type === "income" ? "+" : "−"}{formatMoney(t.amount)}</b>
          <button className="fp-tool" onClick={() => realize(t)} aria-label={"Confirmar " + t.description}><Check size={16} /></button>
        </li>)}</ul> : <p>Nenhum compromisso previsto para o mês.</p>}
      </section>
      <section className="fp-panel fp-lesson">
        <BookOpen size={20} /><h2>{metrics.incomplete ? "Organize seu orçamento" : active.length ? "Planeje sua reserva" : "Comece uma meta"}</h2>
        <button className="fp-more" onClick={() => navigate("learn")}>Abrir guias educativos <ArrowRight size={16} /></button>
      </section>
    </div>
    {!banking && <details className="fp-panel fp-analysis">
      <summary><Wallet size={17} /> Análise dos meus registros</summary>
      {analysis}
    </details>}
  </div>;
}
