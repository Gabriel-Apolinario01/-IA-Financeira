import { Pencil, Plus, Trash2 } from "lucide-react";
import { CATEGORIES, type FinanceState } from "@/lib/types";
import { formatMoney, monthMetrics, safeSum } from "@/lib/finance";
import type { DialogSpec } from "../finance-dialog";
import { Feedback } from "./ui";

type Props = {
  state: FinanceState; month: string; tab: "budget" | "debts"; pending: boolean;
  open: (spec: DialogSpec) => void;
  remove: (type: string, id: string, title: string) => void;
};

function remaining(limit: number, ...values: number[]) {
  try { return formatMoney(safeSum([limit, ...values.map(value => -value)])); }
  catch { return "Indisponível"; }
}

export function Plan({ state, month, tab, pending, open, remove }: Props) {
  const metrics = monthMetrics(state, month);
  const budgets = state.budgets.filter(b => b.month === month);
  const budget = tab === "budget";
  let balance = "Não informado";
  if (state.debts.length) {
    try { balance = formatMoney(safeSum(state.debts.map(d => d.balance))); }
    catch { balance = "Total indisponível"; }
  }

  return <section className="fp-plan card">
    <header>
      <div>
        <h2>{budget ? "Limites do mês" : "Saldo devedor informado"}</h2>
        {!budget && <strong>{balance}</strong>}
        <p>{budget ? "Acompanhe despesas pagas e pendências por categoria." :
          "Dívidas de todos os meses. Vincule cada parcela a uma única despesa e atualize o saldo conforme o credor."}</p>
      </div>
      <button className="button primary" onClick={() => open({ kind: budget ? "budget" : "debt" })}>
        <Plus size={17} />{budget ? "Definir limite" : "Adicionar dívida"}
      </button>
    </header>
    {budget ? budgets.map(b => {
      const paid = metrics.categoryExpenses[b.category] ?? 0;
      const planned = metrics.categoryPending[b.category] ?? 0;
      const label = CATEGORIES.find(c => c.id === b.category)?.label ?? b.category;
      const over = paid > b.limit;
      const atRisk = planned > b.limit - paid;
      return <article key={b.id}>
        <div className="fp-plan-title">
          <h3>{label}</h3>
          <button className="icon-button" aria-label={"Editar limite de " + label} onClick={() => open({ kind: "budget", item: b })}><Pencil size={16} /></button>
          <button className="icon-button" disabled={pending} aria-label={"Excluir limite de " + label}
            onClick={() => remove("budget.delete", b.id, "limite")}><Trash2 size={16} /></button>
        </div>
        <progress aria-label={"Limite usado em " + label} data-over={over} max={Math.max(b.limit, 1)} value={Math.max(0, paid)} />
        <dl>
          <div><dt>Pago</dt><dd>{formatMoney(paid)}</dd></div>
          <div><dt>Limite</dt><dd>{formatMoney(b.limit)}</dd></div>
          <div><dt>Restante</dt><dd>{remaining(b.limit, paid)}</dd></div>
          <div><dt>Pendente</dt><dd>{formatMoney(planned)}</dd></div>
          <div><dt>Após pendências</dt><dd>{remaining(b.limit, paid, planned)}</dd></div>
        </dl>
        {(over || atRisk) && <p className="fp-over">{over ? "Limite ultrapassado pelos pagamentos." : "As pendências ultrapassam o valor restante."}</p>}
      </article>;
    }) : state.debts.map(d => {
      const linked = state.transactions.find(t => t.id === d.transactionId);
      return <article key={d.id}>
        <div className="fp-plan-title">
          <h3>{d.name}</h3>
          <button className="icon-button" aria-label={"Editar " + d.name} onClick={() => open({ kind: "debt", item: d })}><Pencil size={16} /></button>
          <button className="icon-button" disabled={pending} aria-label={"Excluir " + d.name}
            onClick={() => remove("debt.delete", d.id, "dívida")}><Trash2 size={16} /></button>
        </div>
        <dl>
          <div><dt>Saldo devedor</dt><dd>{formatMoney(d.balance)}</dd></div>
          <div><dt>Parcela</dt><dd>{d.installment === null ? "Não informada" : formatMoney(d.installment)}</dd></div>
          <div><dt>Vencimento</dt><dd>{d.dueDate ? d.dueDate.split("-").reverse().join("/") : "Não informado"}</dd></div>
          <div><dt>Juros</dt><dd>{d.interestUnit === "unknown" || d.interestRate === null ? "Não informados" :
            d.interestRate + "% " + (d.interestUnit === "monthly" ? "ao mês" : "ao ano")}</dd></div>
        </dl>
        <p>{linked ? [linked.description, formatMoney(linked.amount), linked.status === "planned" ? "Prevista" : "Paga"].join(" · ") :
          "Sem parcela vinculada ao orçamento"}</p>
      </article>;
    })}
    {!(budget ? budgets : state.debts).length && <Feedback kind="empty"
      title={budget ? "Nenhum limite definido" : "Nenhuma dívida cadastrada"}
      text={budget ? "Escolha uma categoria para acompanhar." : "O saldo devedor fica separado das despesas mensais."} />}
  </section>;
}
