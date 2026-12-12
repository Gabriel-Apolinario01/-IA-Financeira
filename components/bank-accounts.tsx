"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";

import { Landmark, RefreshCw, ShieldCheck, Plus, Unplug, CircleCheck, LockKeyhole } from "lucide-react";
import Decimal from "decimal.js";
import { Feedback } from "./finpilot/ui";

const Connect = dynamic(() => import("react-pluggy-connect").then(module => module.PluggyConnect), { ssr: false });
type Connection = {
  reference: string;
  institution: string | null;
  revocationPending: boolean;
  expires: string | null;
  updated: string | null;
  accounts: { type: string; id: string; name: string; balance: string; currencyCode: string }[];
  investments?: { id: string; name: string; balance: string; currencyCode: string }[];
  transactions: { id: string; date: string; status: string; description: string; amount: string; currencyCode: string }[];
};
type Session = { token: string; connectors: number[]; reference: string };
function currency(value: string | null, code: string) {
  if (!value || !/^-?\d+(?:\.\d+)?$/.test(value) || !/^[A-Z]{3}$/.test(code)) return "Não informado";
  const amount = new Decimal(value);
  const digits = Math.max(2, amount.decimalPlaces());
  if (digits > 20) return "Não informado";
  // Intl accepts decimal strings without a lossy conversion to a binary float.
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: code, minimumFractionDigits: digits,
    maximumFractionDigits: digits }).format(amount.toFixed(digits) as unknown as number);
}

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

export function BankAccounts({ month, generation }: { month: string; generation: string }) {
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [answer, setAnswer] = useState("");
  const [connections, setConnections] = useState<Connection[]>([]);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [synthetic, setSynthetic] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [failed, setFailed] = useState(false);
  const consent = useRef<HTMLDialogElement>(null);
  const [now, setNow] = useState(Date.now);
  const applySnapshot = useCallback((data: {
    enabled: boolean; profile?: string; generation?: string; connections: Connection[]; preferences?: Preferences;
  }) => {
    if (data.enabled && (!generation || data.generation !== generation)) throw new Error("Sessão alterada");
    setSynthetic(data.profile === "synthetic");
    setEnabled(data.enabled);
    setConnections(data.connections);
    setPreferences(data.preferences ?? null);
    setNow(Date.now());
    setFailed(false);
  }, [generation]);
  async function refresh() { applySnapshot(await call()); }
  useEffect(() => {
    let active = true;
    void call().then(data => { if (active) applySnapshot(data); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [applySnapshot]);
  useEffect(() => {
    const expires = Math.min(...connections.map(c => c.expires ? Date.parse(c.expires) : Infinity).filter(t => t > now));
    if (!Number.isFinite(expires)) return;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.min(expires - Date.now(), 2147483647));
    return () => clearTimeout(timer);
  }, [now, connections]);

  async function act(operation: () => Promise<void>, success = "") {
    setNotice(""); setPending(true); setAnswer("");
    try { await operation(); setNotice(success); }
    catch {
      setFailed(true); setPreferences(null); setConnections([]);
      setNotice("Não foi possível confirmar a operação. Confira a lista antes de tentar novamente.");
    } finally { setPending(false); }
  }
  const reload = <button className="button secondary" disabled={pending || !!session}
    onClick={() => void act(() => refresh(), "Lista atualizada com os dados disponíveis no FinPilot.")}>
    <RefreshCw size={16} />Atualizar lista</button>;
  const connect = <button className="button primary" disabled={pending || !!session}
    onClick={() => consent.current?.showModal()}><Plus size={17} />Conectar conta</button>;
  const expired = (item: Connection) => !!item.expires && !(Date.parse(item.expires) > now);
  const accessible = (item: Connection) => !expired(item) && !item.revocationPending && item.updated && item.institution;

  return <section className="fp-bank" aria-label="Minhas contas bancárias" aria-busy={pending}>
    {failed ? <Feedback kind="error" title="Confira suas conexões" text={notice || "Não foi possível carregar suas contas."}>{reload}</Feedback>
      : enabled === null ? <Feedback kind="loading" title="Consultando suas contas…" />
      : !enabled ? <Feedback kind="empty" icon={Landmark} title="Conexão de teste indisponível" text="Você pode continuar com lançamentos manuais." />
      : <>
        <div className="fp-bank-tools">
          <span className="fp-chip"><ShieldCheck size={16} />{synthetic ? "Simulação local" : "Sandbox Pluggy"} · Somente leitura</span>
          {reload}{connections.length > 0 && connect}
        </div>
        {pending ? <p role="status">Processando…</p> : notice && <p role="status">{notice}</p>}
        {!connections.length && <div className="card fp-bank-intro">
          <div className="fp-emblem"><Landmark size={32} /></div>
          <h2>Suas contas em um só lugar</h2>
          <p>Acompanhe saldos e movimentações sem enviar extratos a cada consulta. A conexão é opcional.</p>
          {connect}
          <small>Use dados de teste. Você pode revogar o acesso quando quiser.</small>
        </div>}
        <dialog className="fp-prompt" ref={consent} aria-labelledby="fp-consent-title">
          <div className="fp-emblem"><ShieldCheck size={28} /></div>
          <h2 id="fp-consent-title">Autorizar conexão de teste?</h2>
          <p>{synthetic ? "Instituição Fictícia LAS · Simulação local, sem acesso a bancos reais." : "Autorização de teste pela Pluggy Sandbox."}</p>
          <p>O FinPilot poderá guardar e exibir saldos e movimentações. Não movimenta dinheiro. Revogue o acesso em Contas para apagar os dados dessa conexão.</p>
          <div className="fp-bank-tools">
            <button className="button secondary" onClick={() => consent.current?.close()}>Cancelar</button>
            <button className="button primary" disabled={pending} onClick={() => {
              consent.current?.close();
              void act(async () => {
                const result = await call({ action: "connect" }, generation);
                if (!synthetic) return setSession(result);
                await call({ action: "attach", reference: result.reference, item: result.item }, generation);
                await refresh();
              }, synthetic ? "Conta de teste conectada." : "");
            }}>Conectar instituição de teste</button>
          </div>
        </dialog>
        {connections.map(item => <article className="card fp-institution" key={item.reference}>
          <header><div className="fp-emblem"><Landmark size={24} /></div>
            <div><h3>{item.institution || "Instituição de teste"}</h3>
              <small>{item.revocationPending ? "Revogação pendente" : expired(item) ? "Autorização expirada" :
                accessible(item) ? "Dados recebidos em " + new Date(item.updated!).toLocaleString("pt-BR") : "Sem dados vigentes. Verifique a autorização."}</small>
            </div>
            {accessible(item) && <span className="fp-chip"><CircleCheck size={15} />Conectada</span>}
          </header>
          {accessible(item) && <>
            {item.accounts.map(a => <div className="fp-bank-line" key={a.id}>
              <div><strong>{a.name}</strong><small>{a.type === "BANK" ? "Saldo da conta" : a.type === "CREDIT" ? "Cartão de crédito" : "Valor informado"} · {a.currencyCode}</small></div>
              <b>{currency(a.balance, a.currencyCode)}</b>
            </div>)}
            {!item.accounts.length && <p>Saldo não informado</p>}
            {!!item.investments?.length && <details><summary>Investimentos ({item.investments.length})</summary>
              {item.investments.map(h => <div className="fp-bank-line" key={h.id}>{h.name}<b>{currency(h.balance, h.currencyCode)}</b></div>)}
            </details>}
            <details><summary>Movimentações ({item.transactions.length})</summary>
              {!item.transactions.length && <p>Sem movimentações disponíveis.</p>}
              {[...item.transactions].sort((a,b) => b.date.localeCompare(a.date)).map(tx =>
                <div className="fp-bank-line" key={tx.id}>
                  <div>{tx.description}<small>{tx.date.slice(0,10).split("-").reverse().join("/")} · {tx.status === "POSTED" ? "Efetivada" : "Não confirmada"}</small></div>
                  <strong>{currency(tx.amount, tx.currencyCode)}</strong>
                </div>)}
            </details>
          </>}
          <footer>{item.expires && <small>Validade até {new Date(item.expires).toLocaleString("pt-BR")}</small>}
            <button className="text-link" disabled={pending} onClick={() => {
              if (window.confirm("Revogar a conexão e apagar os dados importados desta instituição?"))
                void act(async () => { await call({ action: "disconnect", reference: item.reference }, generation); await refresh(); }, "Lista consultada após o pedido de revogação.");
            }}><Unplug size={15} />{item.revocationPending ? "Retomar revogação" : "Revogar conexão"}</button>
          </footer>
        </article>)}
        <small>Atualizar lista consulta apenas os dados já recebidos pelo FinPilot.</small>
        {preferences && <details className="card fp-bank-controls"><summary><LockKeyhole size={16} /> Permissões do assistente e trilhas</summary>
          <p>Estas consultas usam somente dados das conexões de teste. Sem envio a IA externa.</p>
          {Object.entries(permissionLabels).map(([key,label]) => <label className="checkbox" key={key}>
            <input type="checkbox" disabled={pending} checked={preferences.grants[key as keyof Grants]}
              onChange={e => {
                const grants = { ...preferences.grants, [key]: e.target.checked };
                void act(async () => { await call({ action: "permissions", grants: { ...grants, external: false } }, generation); await refresh(); });
              }} />{label}</label>)}
          {preferences.memory && <p>Última trilha · {preferences.memory.month} · {preferences.memory.lesson}</p>}
          {connections.some(accessible) && <><h3>Consultas locais · {month}</h3>
            <div className="fp-bank-tools">{(["totals", "details", "education"] as const).map((operation, index) => <button key={operation}
              className="button secondary" disabled={pending || !preferences.grants[operation]}
              onClick={() => void act(async () => {
                const data = await call({ action: "insight", month, operation, useExternal: false }, generation);
                await refresh();
                setAnswer(data.summary);
              })}>{["Consultar entradas e saídas", "Quanto saiu para alimentação?", "Gerar trilha do mês"][index]}</button>)}</div>
            {answer && !connections.some(expired) && <p role="status">{answer}</p>}
          </>}
        </details>}
      </>}
    {session && !synthetic && <Connect connectToken={session.token} includeSandbox connectorIds={session.connectors}
      onClose={() => setSession(null)} onError={() => { setSession(null); setNotice("A conexão não foi concluída."); }}
      onLoadError={() => { setSession(null); setNotice("Falha ao abrir a Pluggy."); }}
      onSuccess={({ item }) => void act(async () => {
        setSession(null);
        await call({ action: "attach", reference: session.reference, item: item.id }, generation);
        await refresh();
      })} />}
  </section>;
}
