"use client";

import { useMemo, useState } from "react";
import { ChartNoAxesCombined, ChartPie, Table2 } from "lucide-react";
import {
  Area, Bar, CartesianGrid, ComposedChart, Line, ReferenceLine,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { formatMoney } from "@/lib/finance";
import type { FinanceState } from "@/lib/types";
import type { BankView } from "./bank-view";
import { percent, timeline, type Slice, type Timeline } from "./overview-data";

const money = (n: number | null) => n === null ? "—" : formatMoney(n);
const compact = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const palette = ["#167557", "#59b39a", "#e2ac5c", "#7196d2", "#a68ac7", "#dd8376", "#8ba4a2", "#569eba", "#999466", "#cb88b4", "#5b7794"];

export function Evolution({ state, month, bank }: {
  state: FinanceState; month: string; bank: BankView["transactions"] | null;
}) {
  const [range, setRange] = useState<Timeline>("days");
  const [table, setTable] = useState(false);
  const data = useMemo(() => timeline(state, month, bank, range), [month, bank, range, state]);
  const daily = range === "days";
  const labels = bank ? ["Entradas", "Saídas", "Fluxo líquido"] : ["Receitas", "Despesas", "Resultado"];
  const hasData = data.some(d => d.expense !== null || d.income !== null);
  const toggle = table ? "Mostrar gráfico" : "Ver tabela de valores";
  return <section className="fp-panel fp-evolution" aria-label="Evolução financeira">
    <header>
      <h2>Evolução financeira</h2>
      <div className="fp-chart-controls">
        <button type="button" title={toggle} aria-label={toggle} onClick={() => setTable(!table)}>
          {table ? <ChartNoAxesCombined size={17} /> : <Table2 size={16} />}
        </button>
        <select aria-label="Período do gráfico" value={range} onChange={e => setRange(e.target.value as Timeline)}>
          <option value="days">No mês</option>
          <option value="months">6 meses</option>
        </select>
      </div>
    </header>
    {!hasData ? <div className="fp-no-chart"><ChartNoAxesCombined />Sem registros realizados no período.</div> : table ?
      <div className="fp-data-scroll" tabIndex={0} role="region" aria-label="Valores da evolução">
        <table><caption>{daily ? "Acumulado por dia" : "Totais por mês"} · — indica ausência de dados</caption>
          <thead><tr><th>{daily ? "Dia" : "Mês"}</th>{labels.map(label => <th key={label}>{label}</th>)}</tr></thead>
          <tbody>{data.map(d => <tr key={d.label}><th scope="row">{d.label}</th><td>{money(d.income)}</td>
            <td>{money(d.expense)}</td><td>{money(d.result)}</td></tr>)}</tbody>
        </table>
      </div> :
      <>
        <div className="fp-plot">
          <ResponsiveContainer minWidth={0} width="100%" height="100%" initialDimension={{ width: 460, height: 198 }}>
            <ComposedChart data={data} margin={{ left: 0, right: 12, top: 12, bottom: 0 }}
              title={daily ? "Valores acumulados por dia em reais" : "Valores mensais em reais"}>
              <defs><linearGradient id="fp-flow-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--fp-line)" stopOpacity={0.19} />
                <stop offset="100%" stopColor="var(--fp-line)" stopOpacity={0.015} />
              </linearGradient></defs>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
              <XAxis dataKey="label" axisLine={false} tickLine={false} minTickGap={18} tickMargin={9}
                tick={{ fill: "var(--muted)", fontSize: 12 }} />
              <YAxis width={70} tickCount={5} axisLine={false} tickLine={false}
                tickFormatter={n => "R$ " + compact.format(n / 100)} tick={{ fill: "var(--muted)", fontSize: 11 }} />
              <Tooltip cursor={{ stroke: "var(--muted)", fill: "var(--fp-hover)" }}
                contentStyle={{ background: "var(--paper)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 13 }}
                itemStyle={{ color: "var(--ink)" }} labelFormatter={label => daily ? "Até o dia " + label : label}
                formatter={value => formatMoney(Number(value))} isAnimationActive={false} />
              <ReferenceLine y={0} stroke="var(--border)" />
              {daily ? <Area dataKey="result" type="linear" name={labels[2]} stroke="var(--fp-line)" strokeWidth={2.6}
                fill="url(#fp-flow-fill)" dot={{ r: 2, strokeWidth: 0, fill: "var(--fp-line)" }} isAnimationActive={false} /> :
                <Line dataKey="result" name={labels[2]} stroke="var(--fp-line)" strokeWidth={2.5} isAnimationActive={false} />}
              {daily ? <Line dataKey="income" name={labels[0]} stroke="var(--fp-in)" strokeWidth={2.1}
                strokeDasharray="6 4" dot={{ r: 1.5, strokeWidth: 0, fill: "var(--fp-in)" }} isAnimationActive={false} /> :
                <Bar dataKey="income" name={labels[0]} fill="var(--fp-in)" maxBarSize={28} radius={[4,4,0,0]} isAnimationActive={false} />}
              {daily ? <Line dataKey="expense" name={labels[1]} stroke="var(--fp-out)" strokeWidth={2.2}
                dot={{ r: 1.8, strokeWidth: 0, fill: "var(--fp-out)" }} isAnimationActive={false} /> :
                <Bar dataKey="expense" name={labels[1]} fill="var(--fp-out)" maxBarSize={28} radius={[4,4,0,0]} isAnimationActive={false} />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="fp-legend">
          {labels.map(label => <span key={label}>{label}</span>)}
          <small>{daily ? "Acumulado diário" : "Totais mensais"}</small>
        </div>
      </>}
  </section>;
}

export function Categories({ slices, total, bank, filter }: {
  slices: Slice[]; total: number | null; bank: boolean; filter: (id: string) => void;
}) {
  const [all, setAll] = useState(false);
  const canCompare = total !== null && total > 0 && slices.every(s => s.cents >= 0);
  const shown = all ? slices : slices.slice(0, 5);
  const colors = slices.map((slice, index) => {
    const offset = slices.slice(0, index).reduce((sum, part) => sum + part.cents, 0);
    return palette[index % palette.length] + " " + (offset / (total || 1) * 100) + "% " +
      ((offset + slice.cents) / (total || 1) * 100) + "%";
  });
  return <section className="fp-panel fp-distribution">
    <header><h2>{bank ? "Saídas por categoria" : "Gastos por categoria"}</h2>
      {slices.length > 5 && <button className="fp-more" onClick={() => setAll(!all)} aria-expanded={all}>
        {all ? "Ver menos" : "Ver todas (" + slices.length + ")"}</button>}
    </header>
    {slices.length ? <div className="fp-slices">
      {canCompare && <div className="fp-ring" style={{ background: "conic-gradient(" + colors.join(",") + ")" }}>
        <div><small>{bank ? "Saídas" : "Total gasto"}</small><strong>{money(total)}</strong></div>
      </div>}
      <ul>{shown.map((s, i) => {
        const content = <><i style={{ backgroundColor: palette[i % palette.length] }} />
          <span>{s.label}</span>{canCompare && <small>{percent(s.cents / total)}</small>}<strong>{money(s.cents)}</strong></>;
        return <li key={s.id}>
          <button title={"Filtrar lançamentos de " + s.label} onClick={() => filter(s.id)}>{content}</button>
        </li>;
      })}</ul>
      {!canCompare && <small>Os estornos afetam o total. Veja os valores líquidos de cada categoria.</small>}
    </div> : <div className="fp-no-chart"><ChartPie />Ainda não há gastos neste período.</div>}
  </section>;
}
