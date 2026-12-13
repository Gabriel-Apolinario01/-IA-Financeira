"use client";

import { useState, type FormEvent } from "react";
import { ChartNoAxesColumnIncreasing, Info, TrendingUp } from "lucide-react";
import { formatMoney, parseMoney, simulate } from "@/lib/finance";
import { Field } from "../finance-dialog";
import { Feedback } from "./ui";

export function Simulator() {
  const [result, setResult] = useState<ReturnType<typeof simulate> | null>(null);
  const [error, setError] = useState("");
  const [rate, setRate] = useState("0");
  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    try {
      setResult(simulate({
        initial: parseMoney(String(form.get("initial"))),
        monthly: parseMoney(String(form.get("monthly"))),
        months: Number(form.get("months")),
        annualRate: String(form.get("rate")),
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Confira os valores informados.");
      setResult(null);
    }
  }

  const maximum = result ? Math.max(...result.rows.map(r => r.balance), 1) : 1;
  // Keep the chart readable on narrow screens. The table includes every month.
  const bars = result?.rows.filter((_, i, rows) => rows.length <= 12 ||
    i % Math.ceil(rows.length / 11) === 0 || i === rows.length - 1);
  return <div className="simulator fp-practice">
    <section className="card simulator-form">
      <h2>Quanto você pode acumular?</h2>
      <p>Simule aportes no fim de cada mês com uma taxa hipotética.</p>
      <form onSubmit={calculate} onChange={() => { setResult(null); setError(""); }}>
        <div className="form-grid">
          <Field label="Capital inicial (R$)"><input name="initial" inputMode="decimal" required defaultValue="0,00" /></Field>
          <Field label="Aporte mensal (R$)"><input name="monthly" inputMode="decimal" required defaultValue="100,00" /></Field>
        </div>
        <div className="form-grid">
          <Field label="Prazo em meses"><input name="months" type="number" min="0" max="600" step="1" required defaultValue="12" /></Field>
          <Field label="Taxa anual efetiva hipotética (%)">
            <input name="rate" inputMode="decimal" required value={rate} onChange={e => setRate(e.target.value)} />
          </Field>
        </div>
        {rate.trim().startsWith("-") && <div className="notice warning">Uma taxa negativa representa perda de valor no cenário. Deve ser maior que −100% ao ano.</div>}
        {error && <div className="notice error" role="alert">{error}</div>}
        <button className="button primary" type="submit">Simular cenário <TrendingUp size={18} /></button>
      </form>
      <details>
        <summary>Como funciona o cálculo</summary>
        <p className="fine-print">A taxa mensal equivalente é (1 + taxa anual)^(1/12) − 1. O cálculo usa precisão decimal, sem acumular arredondamentos. Os valores exibidos são arredondados para centavos, com metade para cima.</p>
      </details>
    </section>
    <section className="card simulator-result" aria-live="polite">
      {result ? <>
        <div className="simulator-number"><span>Saldo projetado</span><strong>{formatMoney(result.balance)}</strong></div>
        <dl className="number-list">
          <div><dt>Total aportado</dt><dd>{formatMoney(result.contributed)}</dd></div>
          <div><dt>{result.growth < 0 ? "Perda simulada" : "Rendimento simulado"}</dt>
            <dd className={result.growth < 0 ? "red-text" : "green-text"}>{formatMoney(result.growth)}</dd></div>
        </dl>
        {!!bars?.length && <figure>
          <div className="simulator-chart" aria-hidden="true">
            {bars.map(r => <div key={r.month} title={"Mês " + r.month + " · " + formatMoney(r.balance)}>
              <i style={{ height: (r.balance / maximum * 100) + "%" }} /><small>{r.month}</small>
            </div>)}
          </div>
          <figcaption className="caption">Saldo projetado por mês</figcaption>
        </figure>}
      </> : <Feedback kind="empty" icon={ChartNoAxesColumnIncreasing} title="O efeito do tempo"
        text="Simule para comparar seus aportes com o saldo projetado." />}
      <div className="notice"><Info size={17} /><span><strong>Cenário hipotético, sem garantia de retorno.</strong><br />
        Impostos, custos e inflação não estão incluídos.</span></div>
    </section>
    {result && <details className="card simulator-table">
      <summary>Evolução mês a mês</summary>
      <div className="table-scroll" role="region" aria-label="Valores mensais projetados" tabIndex={0}>
        <table className="data-table">
          <thead><tr><th>Mês</th><th className="numeric">Total aportado</th><th className="numeric">Rendimento / perda</th><th className="numeric">Saldo projetado</th></tr></thead>
          <tbody>{result.rows.map(row => <tr key={row.month}>
            <th scope="row">{row.month}</th><td className="numeric">{formatMoney(row.contributed)}</td>
            <td className="numeric">{formatMoney(row.growth)}</td><td className="numeric money">{formatMoney(row.balance)}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </details>}
  </div>;
}
