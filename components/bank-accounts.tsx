"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";

import { Landmark, RefreshCw, ShieldCheck, Plus, Unplug, CircleCheck, LockKeyhole } from "lucide-react";
import Decimal from "decimal.js";
import { PairOwner } from "./finpilot/pair-owner";
import { Feedback } from "./finpilot/ui";

const Connect = dynamic(() => import("react-pluggy-connect").then(module => module.PluggyConnect), { ssr: false });
type Connection = {
  reference: string;
  refreshBy?: string;
  status?: "stale" | "ready" | "expired" | "pending" | "unavailable" | "revoked";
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
    headers: { "Content-Type": "application/json", ...(generation ? { "x-las-generation": generation } : { "x-las-options": "1" }) }, body: payload ? JSON.stringify(payload) : undefined });
  if (!res.ok) throw new Error("Não foi possível acessar as contas. Tente novamente.");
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
  const [pairing, setPairing] = useState(false);
  const [profile, setProfile] = useState("");
  const synthetic = profile === "synthetic";
  const personal = profile === "personal";
  const [options, setOptions] = useState<{ slots: number[]; selection: string }>();
  const [slot, setSlot] = useState(0);
  const [session, setSession] = useState<Session | null>(null);
  const attempts = useRef(new Map<string, number>());
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [failed, setFailed] = useState(false);
  const consent = useRef<HTMLDialogElement>(null);
  const [now, setNow] = useState(Date.now);
  const applySnapshot = useCallback((data: {
    enabled: boolean; pairing?: boolean; profile?: string; options?: { slots: number[]; selection: string }; generation?: string; connections: Connection[]; preferences?: Preferences;
  }) => {
    if (data.enabled && (!generation || data.generation !== generation)) throw new Error("Sessão alterada");
    setAnswer("");
    setProfile(data.profile ?? "");
    setOptions(data.options);
    setSlot(data.options?.slots[0] ?? 0);
    setEnabled(data.enabled);
    setPairing(!!data.pairing);
    setConnections(data.connections);
    setPreferences(data.preferences ?? null);
    setNow(Date.now());
    setFailed(false);
  }, [generation]);
  const requestId = useRef(0);
  const canRefresh = useEffectEvent(() => !consent.current?.open && !session && !pending);
  async function refresh() {
    const id = ++requestId.current;
    const data = await call();
    if (id === requestId.current) applySnapshot(data);
  }
  useEffect(() => {
    let active = true;
    function load() {
      const id = ++requestId.current;
      void call().then(data => { if (active && id === requestId.current && canRefresh()) applySnapshot(data); }).catch(() => {
        if (active && id === requestId.current) { setFailed(true); setConnections([]); setAnswer(""); }
      });
    }
    load();
    const onFocus = () => {
      // Never replace a selection while the user is confirming it.
      if (canRefresh()) load();
    };
    window.addEventListener("focus", onFocus);
    return () => { active = false; window.removeEventListener("focus", onFocus); };
  }, [applySnapshot]);
  useEffect(() => {
    const expires = Math.min(...connections.flatMap(c => [c.expires, c.refreshBy].map(t => t ? Date.parse(t) : Infinity)).filter(t => t > now));
    if (!Number.isFinite(expires)) return;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.min(expires - Date.now(), 2147483647));
    return () => clearTimeout(timer);
  }, [now, connections]);

  async function act(operation: () => Promise<void>, success = "") {
    requestId.current++;
    setNotice(""); setPending(true); setAnswer("");
    try { await operation(); setNotice(success); }
    catch {
      setFailed(true); setPreferences(null); setConnections([]);
      setNotice("Não foi possível confirmar a operação. Confira a lista antes de tentar novamente.");
    } finally { setPending(false); }
  }
  // Passport refreshes the underlying bank daily. Explicitly opted-in links only:
  // this separate POST reads the proxy. It never asks Pluggy to update the bank.
  const checkDaily = useEffectEvent(() => {
    if (!personal || pending || failed || consent.current?.open || document.visibilityState !== "visible") return;
    const time = Date.now();
    const due = connections.find(item => (item.status === "ready" || item.status === "stale") && !item.revocationPending && item.updated &&
      (!item.expires || Date.parse(item.expires) > time) && time - Date.parse(item.updated) >= 86_400_000 &&
      time - (attempts.current.get(item.reference) ?? 0) >= 3_600_000);
    if (!due) return;
    attempts.current.set(due.reference, time);
    void act(async () => { await call({ action: "sync", reference: due.reference }, generation); await refresh(); });
  });
  useEffect(() => {
    if (!personal || !connections.length || pending) return;
    const initial = setTimeout(checkDaily, 250);
    const timer = setInterval(checkDaily, 60_000);
    return () => { clearTimeout(initial); clearInterval(timer); };
  }, [personal, connections, pending]);
  const reload = <button className="button secondary" disabled={pending || !!session}
    onClick={() => void act(() => refresh(), "Lista atualizada.")}>
    <RefreshCw size={16} />Atualizar lista</button>;
  const connect = <button className="button primary" disabled={pending || !!session}
    onClick={() => consent.current?.showModal()}><Plus size={17} />Conectar conta</button>;
  const expired = (item: Connection) => item.status === "expired" || (!!item.expires && !(Date.parse(item.expires) > now));
  const stale = (item: Connection) => item.status === "stale" || (!!item.refreshBy && !(Date.parse(item.refreshBy) > now));
  const accessible = (item: Connection) => !stale(item) && (!item.status || item.status === "ready") && !expired(item) && !item.revocationPending && item.updated && item.institution;

  return <section className="fp-bank" aria-label="Minhas contas bancárias" aria-busy={pending}>
    {failed ? <Feedback kind="error" title="Confira suas conexões" text={notice || "Não foi possível carregar suas contas."}>{reload}</Feedback>
      : enabled === null ? <Feedback kind="loading" title="Consultando suas contas…" />
      : pairing ? <PairOwner generation={generation} />
      : !enabled ? <Feedback kind="empty" icon={Landmark} title="Conexão indisponível" text="Você pode continuar com lançamentos manuais." />
      : <>
        <div className="fp-bank-tools">
          <span className="fp-chip"><ShieldCheck size={16} />{synthetic ? "Simulação local" : personal ? "Meu Pluggy pessoal" : "Sandbox Pluggy"} · Somente leitura</span>
          {reload}{connections.length > 0 && connect}
        </div>
        <small>Atualizar lista consulta apenas os dados já recebidos pelo FinPilot.</small>
        {personal && <p>O Meu Pluggy atualiza as contas a cada 24 h. Use Sincronizar para ler a última atualização.
          {" "}<a className="text-link" href="https://meu.pluggy.ai/" target="_blank" rel="noreferrer">Gerenciar autorizações no Passport</a></p>}
        {pending ? <p role="status">Processando…</p> : notice && <p role="status">{notice}</p>}
        {!connections.length && <div className="card fp-bank-intro">
          <div className="fp-emblem"><Landmark size={32} /></div>
          <h2>Suas contas em um só lugar</h2>
          <p>Acompanhe saldos e movimentações sem enviar extratos a cada consulta. A conexão é opcional.</p>
          {connect}
          <small>{personal ? "Somente contas próprias já autorizadas no Meu Pluggy." : "Use dados de teste. Você pode revogar o acesso quando quiser."}</small>
        </div>}
        <dialog className="fp-prompt" ref={consent} aria-labelledby="fp-consent-title">
          <div className="fp-emblem"><ShieldCheck size={28} /></div>
          <h2 id="fp-consent-title">{personal ? "Vincular minha conexão?" : "Autorizar conexão de teste?"}</h2>
          {personal ? <>
            <p>Selecione uma das suas conexões em <a className="text-link" href="https://meu.pluggy.ai/" target="_blank" rel="noreferrer">Meu Pluggy → Acesso à API</a> e configure o vínculo local.</p>
            {options?.slots.length ? <label>Conexão na ordem da configuração local
              <select value={slot} onChange={event => setSlot(Number(event.target.value))}>
                {options.slots.map(n => <option key={n} value={n}>Conexão {n}</option>)}
              </select>
            </label> : <p>Nenhuma conexão nova configurada. Após configurar, atualize a lista.</p>}
            <p>Com esta autorização, o FinPilot consulta os dados ao vincular e a cada 24 h enquanto Contas estiver aberta. A desvinculação remove a cópia local. Para interromper o compartilhamento na Pluggy, revogue também no Passport.</p>
          </> : <p>{synthetic ? "Instituição Fictícia LAS · Simulação local, sem acesso a bancos reais." : "Autorização de teste pela Pluggy Sandbox."}</p>}
          <p>O FinPilot poderá guardar e exibir saldos e movimentações. Não movimenta dinheiro. Revogue o acesso em Contas para apagar os dados dessa conexão.</p>
          <div className="fp-bank-tools">
            <button className="button secondary" onClick={() => consent.current?.close()}>Cancelar</button>
            <button className="button primary" disabled={pending || (personal && !slot)} onClick={() => {
              consent.current?.close();
              void act(async () => {
                if (personal) {
                  await call({ action: "personal", slot, selection: options?.selection }, generation);
                  return refresh();
                }
                const result = await call({ action: "connect" }, generation);
                if (!synthetic) return setSession(result);
                await call({ action: "attach", reference: result.reference, item: result.item }, generation);
                await refresh();
              }, synthetic ? "Conta de teste conectada." : "");
            }}>{personal ? "Vincular e consultar" : "Conectar instituição de teste"}</button>
          </div>
        </dialog>
        {connections.map(item => <article className="card fp-institution" key={item.reference}>
          <header><div className="fp-emblem"><Landmark size={24} /></div>
            <div><h3>{item.institution || (personal ? "Meu Pluggy" : "Instituição de teste")}</h3>
              <small>{item.revocationPending ? "Revogação pendente" : expired(item) ? "Autorização expirada" :
                item.status === "revoked" ? "Autorização revogada" : item.status === "pending" ? "Atualização em andamento" : stale(item) ? "Sincronização necessária" : item.status === "unavailable" ? "Conexão indisponível" :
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
            {!item.revocationPending && <button className="text-link" disabled={pending} onClick={() =>
              void act(async () => {
                await call({ action: "sync", reference: item.reference }, generation);
                await refresh();
              }, "Consulta concluída. Confira o estado da conexão.")}>
              <RefreshCw size={15} />{expired(item) ? "Consultar após renovar" : "Sincronizar"}
            </button>}
            <button className="text-link" disabled={pending} onClick={() => {
              if (window.confirm(personal ? "Apagar os dados desta conexão no FinPilot? Revogue também o acesso no Meu Pluggy para interromper a autorização externa." : "Revogar a conexão e apagar os dados importados desta instituição?"))
                void act(async () => { await call({ action: "disconnect", reference: item.reference }, generation); await refresh(); }, "Lista consultada após o pedido de revogação.");
            }}><Unplug size={15} />{item.revocationPending ? "Retomar revogação" : personal ? "Desvincular localmente" : "Revogar conexão"}</button>
          </footer>
        </article>)}
        {preferences && <details className="card fp-bank-controls"><summary><LockKeyhole size={16} /> Permissões do assistente e trilhas</summary>
          <p>Consultas locais sobre as contas vinculadas, sem envio a IA externa.</p>
          {Object.entries(permissionLabels).map(([key,label]) => <label className="checkbox" key={key}>
            <input type="checkbox" disabled={pending} checked={preferences.grants[key as keyof Grants]}
              onChange={e => {
                const grants = { ...preferences.grants, [key]: e.target.checked };
                void act(async () => { await call({ action: "permissions", grants: { ...grants, external: false } }, generation); await refresh(); });
              }} />{label}</label>)}
          {preferences.memory && !connections.some(item => expired(item) || stale(item)) && <p>Última trilha · {preferences.memory.month} · {preferences.memory.lesson}</p>}
          {connections.some(accessible) && <><h3>Consultas locais · {month}</h3>
            <div className="fp-bank-tools">{(["totals", "details", "education"] as const).map((operation, index) => <button key={operation}
              className="button secondary" disabled={pending || !preferences.grants[operation]}
              onClick={() => void act(async () => {
                const data = await call({ action: "insight", month, operation, useExternal: false }, generation);
                await refresh();
                setAnswer(data.summary);
              })}>{["Consultar entradas e saídas", "Quanto saiu para alimentação?", "Gerar trilha do mês"][index]}</button>)}</div>
            {answer && !connections.some(item => expired(item) || stale(item)) && <p role="status">{answer}</p>}
          </>}
        </details>}
      </>}
    {session && profile === "sandbox" && <Connect connectToken={session.token} includeSandbox connectorIds={session.connectors}
      onClose={() => setSession(null)} onError={() => { setSession(null); setNotice("A conexão não foi concluída."); }}
      onLoadError={() => { setSession(null); setNotice("Falha ao abrir a Pluggy."); }}
      onSuccess={({ item }) => void act(async () => {
        setSession(null);
        await call({ action: "attach", reference: session.reference, item: item.id }, generation);
        await refresh();
      })} />}
  </section>;
}
