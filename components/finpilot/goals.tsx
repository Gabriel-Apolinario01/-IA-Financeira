"use client";

import { useState } from "react";
import { Archive, CalendarDays, ChevronDown, CircleCheck, Pencil, Plus, RotateCcw, ShieldCheck, Target } from "lucide-react";
import { formatMoney, goalProgress, monthMetrics } from "@/lib/finance";
import type { FinanceState, Goal } from "@/lib/types";
import type { DialogSpec } from "../finance-dialog";
import { Feedback } from "./ui";

type Props = {
  state: FinanceState;
  month: string;
  pending: boolean;
  open: (spec: DialogSpec) => void;
  save: (type: string, payload: Record<string, unknown>) => void;
};

const date = (value: string) => value.split("-").reverse().join("/");
const actions = { deposit: "Aporte", withdrawal: "Retirada", adjustment_in: "Ajuste positivo", adjustment_out: "Ajuste negativo" };

function History({ goal, state, asOf }: { goal: Goal; state: FinanceState; asOf: string }) {
  const movements = state.movements.filter(m => m.goalId === goal.id).sort((a, b) => b.date.localeCompare(a.date));
  const when = (value: string) => date(value) + (value > asOf ? " · Após a posição" : "");
  return <ul className="fp-target-history" aria-label={"Histórico de " + goal.name}>
    <li><span>Saldo inicial<small>{when(goal.initialDate)}</small></span><b>{formatMoney(goal.initialAmount)}</b></li>
    {movements.map(m => <li key={m.id}>
      <span>{actions[m.type]}<small>{when(m.date)}{m.note && " · " + m.note}</small></span>
      <b>{m.type === "deposit" || m.type === "adjustment_in" ? "+" : "−"} {formatMoney(m.amount)}</b>
    </li>)}
  </ul>;
}

export function Goals({ state, month, pending, open, save }: Props) {
  const [showArchived, setShowArchived] = useState(false);
  const [opened, setOpened] = useState<string | null>(null);
  const { guardedAsOf: asOf, guarded } = monthMetrics(state, month);
  const active = state.goals.filter(g => !g.archived);
  const archived = state.goals.filter(g => g.archived);
  const visible = showArchived ? [...active, ...archived] : active;

  return <section className="fp-targets" aria-label="Meus objetivos">
    <div className="fp-target-total" data-tour="goals-summary">
      <div>
        <h2>Guardado em metas</h2>
        <strong>{formatMoney(guarded)}</strong>
        <small>Posição em {date(asOf)}{archived.length > 0 && " · Inclui metas arquivadas"}</small>
      </div>
      <button className="button" disabled={pending} onClick={() => open({ kind: "goal" })}><Plus size={17} />Criar nova meta</button>
    </div>
    <div className="fp-target-tools">
      <p>Valores informados por você. Registrar movimentações não transfere dinheiro nem consulta saldos bancários.</p>
      {archived.length > 0 && <label><input type="checkbox" checked={showArchived}
        onChange={e => setShowArchived(e.target.checked)} />Mostrar metas arquivadas</label>}
    </div>
    {!visible.length && <div className="card">
      <Feedback kind="empty" icon={Target}
        title={archived.length ? "Nenhuma meta ativa" : "O que você quer construir?"}
        text={archived.length ? "Mostre as metas arquivadas para reativar um objetivo." : "Crie um objetivo pessoal ou uma reserva de emergência. Você pode começar sem dinheiro guardado."} />
    </div>}
    <div className="fp-target-grid">
      {visible.map(g => {
        const { balance, remaining, percent, monthlyNeeded } = goalProgress(state, g.id, asOf);
        const complete = remaining === 0;
        const reserve = g.kind === "reserve";
        const expanded = opened === g.id;
        const started = g.initialDate <= asOf;
        const archiveAction = g.archived ? "Reativar" : "Arquivar";
        return <article className="card fp-target" data-archived={g.archived} key={g.id}>
          <header>
            <span className="fp-emblem">{reserve ? <ShieldCheck size={22} /> : <Target size={22} />}</span>
            <div>
              <small>{g.archived && "Arquivada · "}{reserve ? "Reserva de emergência" : "Objetivo pessoal"}</small>
              <h3>{g.name}</h3>
            </div>
            <button className="icon-button" title="Editar meta" aria-label={"Editar meta " + g.name} disabled={pending}
              onClick={() => open({ kind: "goal", item: g })}><Pencil size={16} /></button>
            <button className="icon-button" title={archiveAction} aria-label={archiveAction + " meta " + g.name} disabled={pending}
              onClick={() => save("goal.archive", { id: g.id, archived: !g.archived })}>
              {g.archived ? <RotateCcw size={17} /> : <Archive size={17} />}
            </button>
          </header>
          <div className="fp-target-values"><strong>{formatMoney(balance)}</strong><span>de {formatMoney(g.target)}</span></div>
          <progress value={Math.min(100, Math.max(0, percent))} max={100} aria-label={"Progresso de " + g.name} />
          <div className="fp-target-status">
            <b>{complete ? "100%" : Math.min(99, Math.round(percent)) + "%"}</b>
            {complete ? <b><CircleCheck size={15} />Meta atingida</b> : <span>Faltam {formatMoney(remaining)}</span>}
          </div>
          <div className="fp-target-notes">
            {!started && <p>Início em {date(g.initialDate)}, após a posição selecionada.</p>}
            {reserve && g.essentialBase !== null && g.reserveMonths !== null &&
              <p>Despesas essenciais de {formatMoney(g.essentialBase)} × {g.reserveMonths} {g.reserveMonths === 1 ? "mês" : "meses"}</p>}
            {g.deadline && <p><CalendarDays size={14} /> Prazo desejado em {date(g.deadline)}</p>}
            {started && monthlyNeeded !== null && remaining > 0 && <p>
              <strong>{formatMoney(monthlyNeeded)}/mês</strong> para atingir o prazo. Confira se cabe no orçamento.
            </p>}
          </div>
          <footer>
            <button className="button secondary" onClick={() => open({ kind: "movement", goal: g })} disabled={pending || g.archived}>
              {!g.archived && <Plus size={16} />}{g.archived ? "Reative para movimentar" : "Registrar movimentação"}
            </button>
            <button className="text-link" aria-expanded={expanded} onClick={() => setOpened(expanded ? null : g.id)}>
              {expanded ? "Ocultar" : "Ver"} histórico <ChevronDown size={15} />
            </button>
          </footer>
          {expanded && <History goal={g} state={state} asOf={asOf} />}
        </article>;
      })}
    </div>
  </section>;
}
