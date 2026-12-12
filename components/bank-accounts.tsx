"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";

const Connect = dynamic(() => import("react-pluggy-connect").then(module => module.PluggyConnect), { ssr: false });
type Connection = {
  reference: string;
  institution: string | null;
  revocationPending: boolean;
  updated: string | null;
  accounts: { id: string; name: string; balance: string; currencyCode: string }[];
  investments?: { id: string; name: string; balance: string; currencyCode: string }[];
  transactions: { id: string; date: string; description: string; amount: string; currencyCode: string }[];
};
type Session = { token: string; connectors: number[]; reference: string };
const currency = (value: string, code: string) =>
  Number(value).toLocaleString("pt-BR", { style: "currency", currency: code });

async function call(payload?: object, generation?: string) {
  const res = await fetch("/api/banking", { method: payload ? "POST" : "GET", cache: "no-store",
    headers: { "Content-Type": "application/json", ...(generation ? { "x-las-generation": generation } : {}) }, body: payload ? JSON.stringify(payload) : undefined });
  if (!res.ok) throw new Error("Não foi possível acessar as contas de teste. Tente novamente.");
  return res.json();
}

const permissionLabels = {
  education: "Gerar uma trilha com base no fluxo do mês",
  totals: "Consultar entradas e saídas pelo assistente",
  details: "Consultar as transações para calcular gastos com alimentação",
  memory: "Lembrar a última trilha neste aplicativo",
};
type Grants = Record<keyof typeof permissionLabels, boolean>;
type Preferences = { grants: Grants; memory: { month: string; lesson: string } | null };

export function BankAccounts({ month }: { month: string }) {
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [answer, setAnswer] = useState("");
  const [connections, setConnections] = useState<Connection[]>([]);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [generation, setGeneration] = useState<string>();
  const [synthetic, setSynthetic] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const refresh = useCallback(async () => {
    const data = await call();
    setGeneration(data.generation); setSynthetic(data.profile === "synthetic"); setEnabled(data.enabled);
    setConnections(data.connections);
    setPreferences(data.preferences ?? null);
  }, []);
  useEffect(() => {
    let active = true;
    void call().then(data => {
      if (active) { setGeneration(data.generation); setSynthetic(data.profile === "synthetic"); setEnabled(data.enabled); setConnections(data.connections); setPreferences(data.preferences ?? null); }
    }).catch(() => { if (active) setNotice("Não foi possível carregar as contas."); });
    return () => { active = false; };
  }, []);
  async function act(operation: () => Promise<void>) {
    setNotice(""); setPending(true);
    try { await operation(); } catch { setNotice("Operação indisponível. Tente novamente."); }
    finally { setPending(false); }
  }

  return <section className="card" aria-label="Minhas contas bancárias">
    <h2>Minhas contas bancárias</h2>
    <p>{synthetic ? "Teste local autenticado com instituição fictícia." : "Open Finance Sandbox · A autorização acontece na Pluggy."}</p>
    {enabled === false && <p role="status">A conexão de teste aguarda a configuração do Sandbox.</p>}
    {enabled && <button className="button primary" disabled={pending || !!session}
      onClick={() => void act(async () => { const result = await call({ action: "connect" }, generation); if (synthetic) { await call({ action: "attach", reference: result.reference, item: result.item }, generation); await refresh(); } else setSession(result); })}>Conectar instituição de teste</button>}
    {(enabled || notice) && <button className="button secondary" disabled={pending} onClick={() => void act(refresh)}>Atualizar lista</button>}
    {notice && <p role="status">{notice}</p>}
    {preferences && <details><summary>Permissões do assistente e trilhas</summary>
      {Object.entries(permissionLabels).map(([key,label]) => <label className="checkbox" key={key}>
        <input type="checkbox" disabled={pending} checked={preferences.grants[key as keyof Grants]}
          onChange={e => {
            const grants = { ...preferences.grants, [key]: e.target.checked };
            void act(async () => { await call({ action: "permissions", grants: { ...grants, external: false } }, generation); setAnswer(""); await refresh(); });
          }} />{label}</label>)}
      {preferences.memory && <p>Última trilha · {preferences.memory.month} · {preferences.memory.lesson}</p>}
    </details>}
    {preferences && connections.length > 0 && <div><h3>Assistente bancário · {month}</h3>
      {(["totals", "details", "education"] as const).map((operation, index) => <button key={operation}
        className="button secondary" disabled={pending || !preferences.grants[operation]}
        onClick={() => void act(async () => {
          const data = await call({ action: "insight", month, operation, useExternal: false }, generation);
          setAnswer([data.summary, data.note, data.provider].filter(Boolean).join(" "));
          await refresh();
        })}>{["Consultar entradas e saídas", "Quanto saiu para alimentação?", "Gerar trilha do mês"][index]}</button>)}
      {answer && <p role="status">{answer}</p>}
    </div>}
    {session && !synthetic && <Connect connectToken={session.token} includeSandbox connectorIds={session.connectors}
      onClose={() => setSession(null)} onError={() => { setSession(null); setNotice("A conexão não foi concluída."); }}
      onLoadError={() => { setSession(null); setNotice("Falha ao abrir a Pluggy."); }}
      onSuccess={({ item }) => void act(async () => {
        setSession(null);
        await call({ action: "attach", reference: session.reference, item: item.id }, generation);
        await refresh();
      })} />}
    {connections.map(connection => <article key={connection.reference}>
      <h3>{connection.revocationPending ? "Revogação pendente" : connection.institution ?? "Conexão em espera"}</h3>
      <p>{connection.updated ? "Sincronizada em " + new Date(connection.updated).toLocaleString("pt-BR") : "Aguardando dados ou nova autorização."}</p>
      <dl className="number-list">{connection.accounts.map(account => <div key={account.id}><dt>{account.name}</dt>
        <dd>{currency(account.balance, account.currencyCode)}</dd></div>)}</dl>
      {!!connection.investments?.length && <details><summary>Investimentos ({connection.investments.length})</summary>
        <ul>{connection.investments.map(holding => <li key={holding.id}>{holding.name} · {currency(holding.balance, holding.currencyCode)}</li>)}</ul>
      </details>}
      <details><summary>Movimentações ({connection.transactions.length})</summary>
        <ul>{[...connection.transactions].sort((a,b) => b.date.localeCompare(a.date)).map(tx => <li key={tx.id}>
          {tx.date.slice(0,10).split("-").reverse().join("/")} · {tx.description} · {currency(tx.amount, tx.currencyCode)}
        </li>)}</ul></details>
      <button className="text-link" disabled={pending} onClick={() => {
        if (window.confirm("Revogar a conexão e apagar os dados importados desta instituição?"))
          void act(async () => { await call({ action: "disconnect", reference: connection.reference }, generation); await refresh(); });
      }}>{connection.revocationPending ? "Retomar revogação" : "Revogar conexão"}</button>
    </article>)}
  </section>;
}
