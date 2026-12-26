"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";

import { Landmark, RefreshCw, ShieldCheck, Plus, Unplug, CircleCheck, LockKeyhole, FileUp } from "lucide-react";
import Decimal from "decimal.js";
import { bankCapabilities, connectionResult, type PersonalChoices } from "@/lib/bank-capabilities";
import { ConnectionFlow, PassportLink } from "./finpilot/connection-flow";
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

export function BankAccounts({ month, generation, importFile }: { month: string; generation: string; importFile: () => void }) {
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [answer, setAnswer] = useState("");
  const [connections, setConnections] = useState<Connection[]>([]);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [flow, setFlow] = useState<"connect" | Connection | null>(null);
  const [profile, setProfile] = useState("");
  const provider = bankCapabilities(profile);
  const personal = provider.method === "passport";
  const [options, setOptions] = useState<PersonalChoices>();
  const widget = useRef<Session | null>(null);
  const submitting = useRef(false);
  const [session, setSession] = useState<Session | null>(null);
  const attempts = useRef(new Map<string, number>());
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [failed, setFailed] = useState(false);
  const [progress, setProgress] = useState("");
  const [now, setNow] = useState(Date.now);
  const applySnapshot = useCallback((data: {
    enabled: boolean; profile?: string; options?: PersonalChoices; generation?: string; connections: Connection[]; preferences?: Preferences;
  }) => {
    if (data.enabled && (!generation || data.generation !== generation)) throw new Error("Sessão alterada");
    setAnswer("");
    if (data.enabled && bankCapabilities(data.profile).method === "disabled") throw new Error();
    setProfile(data.enabled ? data.profile ?? "" : "");
    setOptions(data.options);
    setEnabled(data.enabled);
    setConnections(data.connections);
    setPreferences(data.preferences ?? null);
    setNow(Date.now());
    setFailed(false);
  }, [generation]);
  const requestId = useRef(0);
  const canRefresh = useEffectEvent(() => !flow && !session && !pending && !submitting.current);
  async function refresh() {
    const id = ++requestId.current;
    const data = await call();
    if (id !== requestId.current) throw new Error();
    applySnapshot(data);
    return data as { connections: Connection[] };
  }
  useEffect(() => {
    let active = true;
    function load() {
      const id = ++requestId.current;
      void call().then(data => { if (active && id === requestId.current && canRefresh()) applySnapshot(data); }).catch(() => {
        if (active && id === requestId.current) { setFailed(true); setConnections([]); setAnswer(""); setNotice(""); }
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

  async function act(operation: () => Promise<string | void>, success = "", phase = "Salvando…") {
    if (submitting.current) return;
    submitting.current = true;
    requestId.current++;
    setProgress(phase); setNotice(""); setPending(true); setAnswer("");
    try {
      const result = await operation();
      setNotice(result ?? success);
    } catch {
      setFailed(true); setPreferences(null); setConnections([]); setOptions(undefined);
      setNotice("Não foi possível confirmar a operação. Atualize a lista antes de tentar novamente.");
    } finally { submitting.current = false; setPending(false); }
  }

  async function report(reference: string, sync = false) {
    const data = await refresh();
    const item = data.connections.find(c => c.reference === reference);
    return connectionResult(item?.updated && !item.revocationPending ? item.status ?? "ready" : item?.status, sync);
  }
  function reloadList() {
    setFlow(null);
    void act(async () => { await refresh(); }, "Lista atualizada.", "Consultando contas…");
  }
  function synchronize(item: Connection) {
    void act(async () => {
      await call({ action: "sync", reference: item.reference }, generation);
      return report(item.reference, true);
    }, "", "Sincronizando dados da instituição…");
  }
  function confirm(slot?: number) {
    setFlow(null);
    if (!flow) return;
    if (flow !== "connect") {
      void act(async () => {
        const result = await call({ action: "disconnect", reference: flow.reference }, generation);
        const data = await refresh();
        if (!result.complete || data.connections.some(c => c.reference === flow.reference))
          return "Revogação pendente. Use Retomar revogação para concluir.";
        return personal ? "Conta desvinculada. Revogue o acesso também no Meu Pluggy." : "Conexão revogada.";
      }, "", personal ? "Desvinculando conta…" : "Revogando conexão…");
      return;
    }
    void act(async () => {
      if (personal) {
        if (!slot || !options?.slots.includes(slot)) throw new Error();
        const result = await call({ action: "personal", slot, selection: options.selection }, generation);
        return report(result.reference);
      }
      if (provider.method !== "simulation" && provider.method !== "widget") throw new Error();
      const result = await call({ action: "connect" }, generation);
      if (provider.method === "widget") {
        widget.current = result;
        setSession(result);
        return;
      }
      await call({ action: "attach", reference: result.reference, item: result.item }, generation);
      return report(result.reference);
    }, "", provider.method === "widget" ? "Abrindo a Pluggy…" : "Conectando e sincronizando sua conta…");
  }
  function finishWidget(active: Session, message: string, item?: string) {
    if (widget.current !== active) return;
    widget.current = null;
    setSession(null);
    if (item) void act(async () => {
      await call({ action: "attach", reference: active.reference, item }, generation);
      return report(active.reference);
    }, "", "Sincronizando conta de teste…");
    else setNotice(message);
  }
  // Passport refreshes the underlying bank daily. Explicitly opted-in links only:
  // this separate POST reads the proxy. It never asks Pluggy to update the bank.
  const checkDaily = useEffectEvent(() => {
    if (!provider.daily || pending || failed || flow || document.visibilityState !== "visible") return;
    const time = Date.now();
    const due = connections.find(item => (item.status === "ready" || item.status === "stale") && !item.revocationPending && item.updated &&
      (!item.expires || Date.parse(item.expires) > time) && time - Date.parse(item.updated) >= 86_400_000 &&
      time - (attempts.current.get(item.reference) ?? 0) >= 3_600_000);
    if (!due) return;
    attempts.current.set(due.reference, time);
    synchronize(due);
  });
  useEffect(() => {
    if (!personal || !connections.length || pending) return;
    const initial = setTimeout(checkDaily, 250);
    const timer = setInterval(checkDaily, 60_000);
    return () => { clearTimeout(initial); clearInterval(timer); };
  }, [personal, connections, pending]);
  const busy = pending || !!session;
  const unavailable = !enabled || (personal && (!options?.slots.length || options.configured === false));
  const reload = <button className="button secondary" disabled={busy} onClick={reloadList}>
    <RefreshCw size={16} />Atualizar lista</button>;
  const connect = <button className={unavailable ? "button secondary" : "button primary"} disabled={busy} data-tour="bank-connect"
    onClick={() => setFlow("connect")}><Plus size={17} />Conectar conta</button>;
  const alternative = <button className={unavailable && !connections.length ? "button primary" : "button secondary"} disabled={busy} data-tour="bank-import"
    onClick={importFile}><FileUp size={16} />Importar extrato</button>;
  const expired = (item: Connection) => item.status === "expired" || (!!item.expires && !(Date.parse(item.expires) > now));
  const stale = (item: Connection) => item.status === "stale" || (!!item.refreshBy && !(Date.parse(item.refreshBy) > now));
  const accessible = (item: Connection) => !stale(item) && (!item.status || item.status === "ready") && !expired(item) && !item.revocationPending && item.updated && item.institution;

  return <section className="fp-bank" aria-label="Minhas contas bancárias" aria-busy={pending}>
    {failed ? <Feedback kind="error" title="Confira suas conexões" text={notice || "Não foi possível carregar suas contas."}>
      <div className="fp-bank-tools">{reload}{alternative}</div></Feedback>
      : enabled === null ? <Feedback kind="loading" title="Consultando suas contas…" />
      : <>
        <div className="fp-bank-tools">
          <span className="fp-chip"><ShieldCheck size={16} />{enabled ? provider.label + " · Somente leitura" : "Conexões bancárias"}</span>
          {reload}{connections.length > 0 && <>{alternative}{connect}</>}
        </div>
        {personal && (connections.length > 0 || !!options?.slots.length) && <p>Com esta página aberta, o FinPilot consulta o Passport após 24 h. A atualização depende do banco. <PassportLink>Gerenciar autorizações no Passport</PassportLink></p>}
        {(pending || notice || session) && <p role="status" className="fp-bank-notice">{pending ? progress : session ? "Conclua a autorização no Sandbox da Pluggy." : notice}</p>}
        {!connections.length && <div className="card fp-bank-intro">
          <div className="fp-emblem"><Landmark size={32} /></div>
          <h2>Suas contas em um só lugar</h2>
          <p>{unavailable ? "A conexão bancária ainda não está disponível para esta conta."
            : "Acompanhe saldos e movimentações sem precisar digitar cada lançamento."}</p>
          <div className="fp-bank-tools">{unavailable ? <>{alternative}{connect}</> : <>{connect}{alternative}</>}</div>
          <small>{unavailable ? "Você também pode adicionar lançamentos manualmente." : personal ? "Uso pessoal. Conecte apenas contas da sua titularidade." : "Somente dados de teste. Nenhum banco real será acessado."}</small>
        </div>}
        {flow && <ConnectionFlow provider={provider} options={options} disconnect={flow === "connect" ? undefined : flow}
          cancel={() => { setNotice(flow === "connect" ? "Conexão cancelada." : "A conexão foi mantida."); setFlow(null); }}
          confirm={confirm} importFile={importFile} />}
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
            {personal && (expired(item) || item.status === "revoked") && <PassportLink>Renovar no Meu Pluggy</PassportLink>}
            {!item.revocationPending && <button className="text-link" disabled={busy} onClick={() => synchronize(item)}>
              <RefreshCw size={15} />{expired(item) || item.status === "revoked" ? "Consultar após renovar" : "Sincronizar"}
            </button>}
            <button className="text-link" disabled={busy} onClick={() => setFlow(item)}>
              <Unplug size={15} />{item.revocationPending ? "Retomar revogação" : personal ? "Desvincular localmente" : "Revogar conexão"}</button>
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
    {session && provider.method === "widget" && <Connect connectToken={session.token} includeSandbox connectorIds={session.connectors}
      onClose={() => finishWidget(session, "Conexão cancelada.")}
      onError={() => finishWidget(session, "A conexão não foi concluída. Tente novamente.")}
      onLoadError={() => finishWidget(session, "A Pluggy está indisponível no momento.")}
      onSuccess={({ item }) => finishWidget(session, "", item.id)} />}
  </section>;
}
