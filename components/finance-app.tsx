"use client";
/* eslint-disable @next/next/no-html-link-for-pages -- A full document navigation intentionally exits the demo and reinitializes the identity boundary. */

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from 'next/link';
import { Check, FileUp, CalendarDays, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, ClipboardList, Download, ExternalLink, Leaf, Landmark, LogOut, Plus, ShieldCheck, Sprout, Target, Trash2, TrendingUp, Wallet, X, Pencil, Archive, RotateCcw, Info } from "lucide-react";
import { CATEGORIES, type FinanceState, type Goal } from "@/lib/types";
import { currentMonth, formatMoney, monthMetrics, bettingSummary, goalProgress, savingSuggestions, estimateSaving, parseMoney, simulate, todayISO } from "@/lib/finance";
import { EDUCATION, answerEducation } from "@/lib/education";
import { uid, useFinance } from "@/lib/client-store";

import { FinanceDialog, Field, type DialogSpec } from "./finance-dialog";

import { BankAccounts } from "./bank-accounts";
import { EducationalComparison } from "./educational-comparison";
import { ImportPanel } from "./import-panel";
import { GuidedTour, type GuidedTourHandle } from "./guided-tour";
import { TourHelpMenu } from "./tour-help-menu";
import { PrivacyPanel } from './privacy-panel';
import { FinancialChat } from "./financial-chat";
import { Workspace, isView, type View } from "./finpilot/workspace";
import { Dashboard } from "./finpilot/dashboard";
import { Ledger } from "./finpilot/ledger";
import { useBankView } from "./finpilot/bank-view";
import { shiftMonth, type RecordFilter } from "./finpilot/overview-data";
import { Brand, Feedback } from "./finpilot/ui";
const category = (id: string) => CATEGORIES.find(c => c.id === id) ?? CATEGORIES[CATEGORIES.length - 1];
const dateLabel = (date: string) => date.split("-").reverse().join("/");
const monthLabel = (month: string) => new Date(`${month}-15T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
const join = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(" ");
const LOGIN = "/login";

function Landing() {
  return <div className="landing">
    <header className="landing-nav"><a href="/" aria-label="FinPilot, início"><Brand /></a><div className="landing-nav-actions"><a href="#como-funciona" className="text-link">Como funciona</a><a href={LOGIN} className="button secondary">Entrar</a></div></header>
    <main>
      <section className="landing-hero">
        <div className="hero-copy"><span className="pill"><span className="dot" /> UM PASSO POSSÍVEL, TODOS OS DIAS</span><h1>Entenda seu dinheiro<br /><em>e comece a guardar<br className="desktop-break" /> para o que importa.</em></h1><p>Seu orçamento, seus compromissos e seus planos no mesmo lugar. Para cuidar do presente e construir o futuro no seu ritmo.</p><div className="hero-actions"><a href={LOGIN} className="button primary large">Começar</a></div><div className="hero-note"><ShieldCheck size={17} /><span>Sem conectar seu banco. Você está no controle.</span></div></div>
        <div className="hero-visual" aria-label="Exemplo ilustrativo de organização financeira"><div className="visual-orbit orbit-one" /><div className="visual-orbit orbit-two" /><div className="sample-card"><div className="sample-head"><span className="eyebrow">UM MÊS MAIS CLARO</span><span className="sample-dot" /></div><p className="muted">Resultado do mês</p><strong className="sample-number">R$ 300<span>,00</span></strong><div className="sample-chart"><div><span>Entrou</span><i style={{ width: "100%" }} /><b>R$ 3.000</b></div><div><span>Saiu</span><i style={{ width: "90%" }} /><b>R$ 2.700</b></div></div><div className="sample-footer"><CheckCircle2 size={17} /> Cada valor tem uma história.</div></div><div className="sample-goal"><span className="icon-wash"><Sprout size={26} /></span><div><small>Sua reserva, um passo de cada vez</small><strong>O futuro começa no presente.</strong></div></div><span className="visual-caption">Valores fictícios para ilustrar a ferramenta.</span></div>
      </section>
      <section id="como-funciona" className="landing-how"><div className="section-intro"><span className="eyebrow">CUIDAR DO DINHEIRO PODE SER MAIS SIMPLES</span><h2>Clareza para decidir.<br />Espaço para planejar.</h2></div><div className="feature-grid">{[{ icon: Wallet, title: "Entenda seu mês", text: "Veja o que entrou, o que saiu e quais contas ainda precisam da sua atenção." }, { icon: Sprout, title: "Encontre possibilidades", text: "Explore cenários de economia que fazem sentido para a sua realidade." }, { icon: Target, title: "Dê um nome ao futuro", text: "Organize metas, acompanhe sua reserva e celebre cada passo possível." }].map((f, i) => <article key={f.title}><span className="feature-top"><f.icon size={25} strokeWidth={1.5} /><small>0{i + 1}</small></span><h3>{f.title}</h3><p>{f.text}</p></article>)}</div></section>
      <section className="landing-bottom"><div><span className="eyebrow">SEM PRECISAR SABER TUDO PARA COMEÇAR</span><h2>O primeiro passo é olhar.</h2><p>Conheça os recursos para organizar seu dinheiro no seu ritmo.</p></div><a className="button primary large" href="#como-funciona">Conhecer a aplicação</a></section>
    </main><footer className="landing-footer"><Brand small /><span>Organização financeira e educação, no seu ritmo.</span><span>Não movimentamos dinheiro.</span></footer>
  </div>;
}

export default function FinanceApp({ provider, documentVision, emailSecurity, syntheticBank }: { syntheticBank: boolean; emailSecurity: boolean; provider: "Groq" | "OpenAI"; documentVision: boolean }) {
  const tour = useRef<GuidedTourHandle>(null);
  const store = useFinance();
  const { state, mode, loading, pending, send } = store;

  const [view, setView] = useState<View>("overview");
  const [month, setMonth] = useState(currentMonth());
  const [dialog, setDialog] = useState<DialogSpec | null>(null);
  const [toast, setToast] = useState("");
  const [tab, setTab] = useState("records");
  const [recordFilter, setRecordFilter] = useState<RecordFilter & { month?: string }>({});
  const initialFilter = recordFilter.month === month ? recordFilter : {};
  const [importOpen, setImportOpen] = useState(false);
  const bank = useBankView(syntheticBank && mode === "account" && !loading && !store.error && !store.privacyPending &&
    (view === "overview" || view === "transactions") ? store.workspaceGeneration : "");
  const [showArchived, setShowArchived] = useState(false);
  const [openedGoal, setOpenedGoal] = useState<string | null>(null);
  const [learnTab, setLearnTab] = useState("guide");
  const [question, setQuestion] = useState("Como posso organizar este mês?");
  const [askedQuestion, setAskedQuestion] = useState("Como posso organizar este mês?");
  const [remoteDiagnosis, setRemoteDiagnosis] = useState<(Omit<ReturnType<typeof answerEducation>, "mode"> & { mode: "rules" | "assisted"; providerFallback?: boolean }) | null>(null);
  const [diagnosisPending, setDiagnosisPending] = useState(false);
  const [diagnosisNotice, setDiagnosisNotice] = useState("");
  const diagnosisRequest = useRef(0);
  const [savingPercent, setSavingPercent] = useState<Record<string, number>>({});
  const [appError, setAppError] = useState("");
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("view");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Synchronize the initial browser URL only after hydration.
    if (isView(id)) setView(id);
  }, []);
  useEffect(() => { if (!toast) return; const timeout = window.setTimeout(() => setToast(""), 4200); return () => window.clearTimeout(timeout); }, [toast]);
  const metrics = useMemo(() => monthMetrics(state, month), [state, month]);
  const suggestions = useMemo(() => savingSuggestions(state, month), [state, month]);
  const rulesDiagnosis = useMemo(() => answerEducation(state, month, askedQuestion), [state, month, askedQuestion]);
  const diagnosis = remoteDiagnosis ?? rulesDiagnosis;
  useEffect(() => {
    diagnosisRequest.current += 1;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- A new financial snapshot invalidates the asynchronous external explanation.
    setRemoteDiagnosis(null); setDiagnosisNotice(""); setDiagnosisPending(false);
  }, [state, month]);
  function navigate(next: View) {
    setView(next);
    setAppError("");
    if (next === "transactions") {
      setTab("records");
      setRecordFilter({});
    } else setImportOpen(false);
    if (next === "learn") setLearnTab("guide");
    window.history.replaceState({}, "", `/?mode=${mode}&view=${next}`);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function openRecords(filter: RecordFilter = {}) {
    navigate("transactions");
    setRecordFilter({ ...filter, month });
  }
  async function save(type: string, payload: Record<string, unknown>, id = uid()) { const result = await send(type, payload, id); setToast("Tudo certo. Seus registros foram atualizados."); return result; }
  async function run(action: () => Promise<unknown>) { setAppError(""); try { await action(); } catch (e) { setAppError(e instanceof Error ? e.message : "Não foi possível concluir. Tente novamente."); } }
  async function ask(nextQuestion: string) {
    if (diagnosisPending) return;
    const requestId = ++diagnosisRequest.current;
    setQuestion(nextQuestion); setAskedQuestion(nextQuestion); setRemoteDiagnosis(null); setDiagnosisNotice("");
    if (mode !== "account") return;
    setDiagnosisPending(true);
    try {
      const response = await fetch("/api/diagnosis", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ month, question: nextQuestion }), signal: AbortSignal.timeout(18000) });
      const data = await response.json() as NonNullable<typeof remoteDiagnosis> & { error?: string };
      if (!response.ok) throw new Error(data.error || "O serviço de explicações está indisponível. A análise por regras continua funcionando.");
      if (requestId !== diagnosisRequest.current) return;
      setRemoteDiagnosis(data);
      if (data.providerFallback) setDiagnosisNotice("O provedor de IA não respondeu de forma válida. Exibimos a análise automática por regras.");
    } catch (e) { if (requestId === diagnosisRequest.current) setDiagnosisNotice(e instanceof Error ? e.message : "Não foi possível consultar o serviço. A análise por regras continua disponível."); }
    finally { if (requestId === diagnosisRequest.current) setDiagnosisPending(false); }
  }
  function confirmDelete(type: string, id: string, title: string) { setDialog({ kind: "confirm", title: `Excluir ${title}?`, description: "Este registro será removido e os totais serão recalculados. Essa ação não pode ser desfeita.", destructive: true, action: async () => { await save(type, { id }); } }); }
  function changeMonth(delta: number) {
    const next = shiftMonth(month, delta);
    if (next >= "1900-01" && next <= "2200-12") setMonth(next);
  }
  async function exportData() {
    const data = { mode: "demo", exportedAt: new Date().toISOString(), state };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const link = document.createElement("a"); link.href = url; link.download = `ia-financeira-${mode}-${todayISO()}.json`; link.click(); URL.revokeObjectURL(url); setToast("Exportação preparada.");
  }
  if (loading) return <main className="fp-wait"><Brand /><Feedback kind="loading" title="Carregando seu espaço…" /></main>;
  if (mode === "account" && store.privacyPending) return <main className="settings-grid"><PrivacyPanel profile={state.profile} provider={provider} pending={true} save={async () => {}} /></main>;
  if (mode === "landing") return <Landing />;
  if (mode === "account" && store.error) return <main className="access-screen"><Brand /><h1>Vamos abrir seu espaço.</h1><Feedback kind="error" title={store.error} /><p>Entre novamente para acessar os registros salvos na sua conta.</p><div className="hero-actions"><a href={LOGIN} className="button primary">Ir para o login</a><button className="button secondary" onClick={store.enterDemo}>Abrir a prévia</button></div></main>;
  const canPickMonth = view !== "settings" && view !== "learn";
  const addTransaction = () => setDialog({ kind: "transaction" });
  return <Workspace
    view={view} user={state.profile.name} demo={mode === "demo"} local={store.localPreview}
    security={mode === "account" && emailSecurity}
    edit={() => setDialog({ kind: "profile" })}
    navigate={navigate}
    help={<TourHelpMenu disabled={pending || !!dialog} start={kind => tour.current?.start(kind)}
      guides={() => { navigate("learn"); setLearnTab("guide"); }} />}
    actions={canPickMonth && <>
      <div className="month-control">
        <button className="icon-button" aria-label="Mês anterior" onClick={() => changeMonth(-1)}><ChevronLeft size={18} /></button>
        <label>
          <CalendarDays size={16} />
          <span id="fp-month-name" className="fp-month-long">{monthLabel(month)}</span>
          <span className="fp-month-short" aria-hidden="true">{monthLabel(month).slice(0, 3)}. {month.slice(0, 4)}</span>
          <input aria-label="Mês de referência" aria-describedby="fp-month-name" type="month" value={month}
            min="1900-01" max="2200-12" onChange={e => e.target.value && setMonth(e.target.value)} />
        </label>
        <button className="icon-button" aria-label="Próximo mês" onClick={() => changeMonth(1)}><ChevronRight size={18} /></button>
      </div>
      {view === "overview" && <button className="button primary" onClick={addTransaction}>
        <Plus size={18} />Novo lançamento
      </button>}
      {view === "transactions" && <button data-tour="add-transaction" className="button secondary" onClick={addTransaction}>
        <Plus size={17} />Novo lançamento
      </button>}
    </>}
    overlay={<>
      {dialog && <FinanceDialog key={JSON.stringify([dialog.kind, "item" in dialog ? dialog.item?.id : "goal" in dialog ? dialog.goal.id : null])} spec={dialog} state={state} month={month} pending={pending} close={() => { if (!pending) setDialog(null); }} save={save} />}
      {toast && <div className="toast" role="status"><CheckCircle2 size={18} /><span>{toast}</span><button className="icon-button" aria-label="Fechar confirmação" onClick={() => setToast("")}><X size={15} /></button></div>}
    </>}
  >
      <GuidedTour ref={tour} account={mode === "account"} view={view} disabled={pending || !!dialog} navigate={navigate} />
      {(appError || store.error) && <Feedback kind="error" title={appError || store.error}>
        <button className="icon-button" aria-label="Fechar aviso" onClick={() => { setAppError(""); store.setError(""); }}>
          <X size={17} />
        </button>
      </Feedback>}
      {view === "overview" && !state.profile.onboardingDone && <div className="onboarding-banner"><span className="icon-wash"><Leaf size={23} /></span><div><strong>Vamos começar pelo que você já sabe?</strong><p>Informe seu objetivo e estimativas. Você pode preencher depois.</p></div><button className="button primary" onClick={() => setDialog({ kind: "profile" })}>Configurar meu perfil</button><button className="text-link" disabled={pending} onClick={() => void run(() => save("profile.update", { onboardingDone: true }))}>Agora não</button></div>}
      {view === "overview" && <Dashboard
        state={state} month={month} bank={bank} demo={mode === "demo"} pending={pending}
        records={openRecords} navigate={navigate}
        confirmIncome={() => setDialog({
          kind: "confirm", title: "Confirmar mês sem receita?",
          description: "Você está indicando que não recebeu renda em " + monthLabel(month) + ".",
          action: async () => { await save("profile.update", { confirmedNoIncomeMonths: [...new Set([...state.profile.confirmedNoIncomeMonths, month])] }); },
        })}
        goal={goal => setDialog(goal ? { kind: "movement", goal } : { kind: "goal" })}
        realize={item => setDialog({ kind: "realize", item })}
        analysis={<div className="diagnosis">
          <p className="fine-print">Análise de {monthLabel(month)} · {diagnosis.mode === "assisted" ? "Conceitos organizados com IA" : "Regras locais"}.</p>
          <div className="suggested-questions">
            {["Para onde meu dinheiro está indo?", "Como posso organizar este mês?", "Como planejar minha reserva?"].map(q =>
              <button className="button secondary" key={q} disabled={diagnosisPending} onClick={() => void ask(q)}>{q}</button>)}
          </div>
          <form className="question-form" onSubmit={e => { e.preventDefault(); void ask(question); }}>
            <label className="sr-only" htmlFor="financial-question">Consultar conceito</label>
            <input id="financial-question" value={question} maxLength={500} onChange={e => setQuestion(e.target.value)} required />
            <button className="button secondary" type="submit" disabled={diagnosisPending}>{diagnosisPending ? "Analisando…" : "Consultar"}</button>
          </form>
          {diagnosisNotice && <div className="notice warning" role="status">{diagnosisNotice}</div>}
          <div className="diagnosis-answer" aria-live="polite">
            {!metrics.incomplete && <p>{diagnosis.summary}</p>}
            <h3>Pontos de atenção</h3>
            <ul>{diagnosis.insights.map(i => <li key={i}>{i}</li>)}</ul>
            {diagnosis.actions.length > 0 && <><h3>Próximos passos</h3><ul>{diagnosis.actions.map(a => <li key={a}>{a}</li>)}</ul></>}
            <h3>Conceitos relacionados</h3><p>{diagnosis.answer}</p>
            <div className="diagnosis-sources">{diagnosis.sources.map(s => <a key={s.id} className="source-link" href={s.url}
              target="_blank" rel="noopener noreferrer">{s.sourceTitle}<ExternalLink size={13} /></a>)}</div>
          </div>
        </div>}
      />}
      {view === "accounts" && mode === "account" &&
        <div data-tour="accounts"><BankAccounts key={month + store.workspaceGeneration} generation={store.workspaceGeneration} month={month} /></div>}
      {view === "accounts" && mode === "demo" &&
        <section className="card" data-tour="accounts">
          <Feedback kind="empty" icon={Landmark} title="Minhas contas bancárias"
            text="Os exemplos desta demonstração ficam no navegador. Entre na sua conta para conectar uma instituição de teste.">
            <Link href="/login" prefetch={false} className="button primary">Entrar para conectar <ChevronRight size={16} /></Link>
          </Feedback>
        </section>}
      {view === "transactions" && <>
        <div className="fp-ledger-bar" data-tour="history-tabs">
          <div role="group" aria-label="Organização do mês">
            {[["records","Histórico"],["budget","Orçamento"],["debts","Dívidas"]].map(([key,label]) =>
              <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</button>)}
          </div>
          <button data-tour="document-entry" aria-expanded={tab === "import"}
            onClick={() => { setImportOpen(true); setTab(tab === "import" ? "records" : "import"); }}>
            <FileUp size={16} />{tab === "import" ? "Fechar importação" : "Importar"}
          </button>
        </div>
        <div hidden={tab !== "records"}>
          <Ledger key={month} state={state} month={month} demo={mode === "demo"} bank={bank}
            initialStatus={initialFilter.status ?? ""} initialSource={initialFilter.source} initialCategory={initialFilter.category}
            onEdit={item => setDialog({ kind: "transaction", item })}
            onDelete={item => confirmDelete("transaction.delete", item.id, "lançamento")}
            onRealize={item => setDialog({ kind: "realize", item })} />
        </div>
        {importOpen && <div hidden={tab !== "import"}>
          <ImportPanel state={state} send={send} pending={pending} signedIn={mode === "account"} vision={documentVision} onDocumentHelp={() => tour.current?.start("document")} />
        </div>}
        {(tab === "budget" || tab === "debts") && <div className="section-toolbar">
          <button className="button primary" onClick={() => setDialog({ kind: tab === "budget" ? "budget" : "debt" })}>
            <Plus size={17} />{tab === "budget" ? "Definir limite" : "Adicionar dívida"}
          </button>
        </div>}
        {tab === "budget" && <><div className="notice"><Info size={17} />O restante realizado é limite − despesas pagas. As contas pendentes aparecem separadas.</div><div className="budget-grid">{state.budgets.filter(b => b.month === month).map(b => { const paid = metrics.categoryExpenses[b.category] ?? 0; const planned = metrics.categoryPending[b.category] ?? 0; return <article className="card budget-card" key={b.id}><div className="card-heading"><h2>{category(b.category).label}</h2><span className="row-actions"><button className="icon-button" aria-label={`Editar limite de ${category(b.category).label}`} onClick={() => setDialog({ kind: "budget", item: b })}><Pencil size={15} /></button><button className="icon-button" aria-label={`Excluir limite de ${category(b.category).label}`} onClick={() => confirmDelete("budget.delete", b.id, "limite")}><Trash2 size={15} /></button></span></div><div className="budget-total"><strong>{formatMoney(paid)}</strong><span>de {formatMoney(b.limit)}</span></div><Progress percent={b.limit ? paid / b.limit * 100 : paid ? 100 : 0} alert={paid > b.limit} /><dl className="number-list"><div><dt>Despesas pendentes</dt><dd>{formatMoney(planned)}</dd></div><div><dt>Restante realizado</dt><dd className={paid > b.limit ? "red-text" : ""}>{formatMoney(b.limit - paid)}</dd></div><div><dt>Restante após compromissos</dt><dd>{formatMoney(b.limit - paid - planned)}</dd></div></dl>{paid > b.limit && <p className="inline-alert">Limite ultrapassado em {formatMoney(paid - b.limit)} pelas despesas pagas.</p>}{paid <= b.limit && paid + planned > b.limit && <p className="inline-alert">Com as pendências, o limite será ultrapassado em {formatMoney(paid + planned - b.limit)}.</p>}</article>; })}</div>{!state.budgets.some(b => b.month === month) && <div className="card"><Empty title="Um plano começa com uma referência." text="Escolha uma categoria e defina um limite mensal que você possa revisar ao longo do mês." action={() => setDialog({ kind: "budget" })} actionLabel="Definir primeiro limite" /></div>}</>}
        {tab === "debts" && <><div className="notice"><Info size={18} /><span>Saldo devedor é separado do orçamento. Vincule uma parcela a uma despesa uma única vez e atualize o saldo conforme o credor.</span></div><div className="debt-total card"><span>Saldo devedor informado</span><strong>{formatMoney(state.debts.reduce((sum, d) => sum + d.balance, 0))}</strong><small>Não somado às despesas mensais</small></div><div className="budget-grid">{state.debts.map(d => { const linked = state.transactions.find(t => t.id === d.transactionId); return <article className="card" key={d.id}><div className="card-heading"><h2>{d.name}</h2><span className="row-actions"><button className="icon-button" aria-label={`Editar ${d.name}`} onClick={() => setDialog({ kind: "debt", item: d })}><Pencil size={15} /></button><button className="icon-button" aria-label={`Excluir ${d.name}`} onClick={() => confirmDelete("debt.delete", d.id, "dívida")}><Trash2 size={15} /></button></span></div><strong className="debt-balance">{formatMoney(d.balance)}</strong><dl className="number-list"><div><dt>Parcela informada</dt><dd>{d.installment === null ? "Não informada" : formatMoney(d.installment)}</dd></div><div><dt>Vencimento</dt><dd>{d.dueDate ? dateLabel(d.dueDate) : "Não informado"}</dd></div><div><dt>Juros</dt><dd>{d.interestUnit === "unknown" || d.interestRate === null ? "Não informados" : `${d.interestRate}% ${d.interestUnit === "monthly" ? "ao mês" : "ao ano"}`}</dd></div></dl><div className="linked-transaction"><ClipboardList size={16} /><span>{linked ? `${linked.description} · ${formatMoney(linked.amount)} · ${linked.status === "planned" ? "prevista" : "paga"}` : "Sem parcela vinculada ao orçamento"}</span></div></article>; })}</div>{!state.debts.length && <div className="card"><Empty title="Suas dívidas, com clareza." text="Se tiver dívidas, registre os valores e as condições que conhece. Esse cadastro é opcional." action={() => setDialog({ kind: "debt" })} actionLabel="Cadastrar dívida" /></div>}</>}
      </>}
      {view === "savings" && <>
        <div className="savings-intro" data-tour="savings-intro"><span className="icon-wash"><Sprout size={29} /></span><div><h2>Economizar começa por entender.</h2><p>Você escolhe o que faz sentido. As estimativas abaixo não são dinheiro já economizado e não alteram seus lançamentos.</p></div></div>
        {metrics.result < 0 && <div className="notice error"><Info size={19} /><span>Há um déficit registrado de <strong>{formatMoney(-metrics.result)}</strong>. Primeiro, confira entradas e compromissos. Não existe obrigação de poupar neste momento.</span></div>}
        {metrics.incomplete && <div className="notice warning"><Info size={18} /><span>Diagnóstico parcial: registre receitas ou confirme que não houve renda no mês, na Visão geral.</span></div>}
        <div className="saving-grid">{suggestions.map((s, i) => { const percent = savingPercent[s.category] ?? s.reductionPercent; const estimated = estimateSaving(s.baseAmount, percent); const accepted = state.savingActions.find(a => a.month === month && a.category === s.category); return <article className="card saving-card" key={s.id}><span className="saving-number">0{i + 1}</span><span className="eyebrow">{category(s.category).label}</span><h2>{s.title}</h2><p>{s.reason}</p><div className="saving-base"><span>Valor de origem neste mês</span><strong>{formatMoney(s.baseAmount)}</strong></div><Field label={`Cenário de redução: ${percent}%`}><input type="range" min="0" max="100" step="1" value={percent} onChange={e => setSavingPercent(old => ({ ...old, [s.category]: Number(e.target.value) }))} /></Field><div className="saving-impact"><span>Economia hipotética</span><strong>{formatMoney(estimated)}</strong><small>{formatMoney(s.baseAmount)} × {percent}%</small></div><button className={join("button", accepted ? "secondary" : "primary")} disabled={pending} onClick={() => void run(() => save("savingAction.save", { id: accepted?.id ?? uid(), month, category: s.category, reductionPercent: percent, baseAmount: s.baseAmount, estimatedSaving: estimated }))}>{accepted ? "Atualizar cenário escolhido" : "Escolher este próximo passo"}{accepted && <Check size={16} />}</button></article>; })}</div>
        {!suggestions.length && <div className="card"><Empty title="Vamos olhar os registros primeiro." text="Não há despesas elegíveis suficientes para sugerir uma redução. Registre seus gastos ou considere uma meta adequada à sua realidade." action={() => setDialog({ kind: "transaction" })} actionLabel="Adicionar lançamento" /></div>}
        <section className="card"><div className="card-heading"><h2>Seus passos escolhidos</h2><span className="caption">Cenários em acompanhamento</span></div>{state.savingActions.filter(a => a.month === month).length ? state.savingActions.filter(a => a.month === month).map(a => <div className="chosen-action" key={a.id}><span className="icon-wash"><CheckCircle2 size={21} /></span><div><strong>Rever {category(a.category).label.toLowerCase()}</strong><p>{a.reductionPercent}% sobre {formatMoney(a.baseAmount)} registrados na escolha → {formatMoney(a.estimatedSaving)} de economia estimada.</p><small>Confira o gasto realizado no fim do período. Nenhuma despesa foi reduzida automaticamente.</small></div><button className="icon-button" aria-label={`Remover cenário de ${category(a.category).label}`} onClick={() => void run(() => save("savingAction.delete", { id: a.id }))} disabled={pending}><X size={18} /></button></div>) : <p className="muted">Escolha um cenário acima para acompanhá-lo por aqui. Sem pressa.</p>}</section>
        <div className="gentle-cta"><div><h2>Guardar pode começar pequeno.</h2><p>Defina um objetivo sem assumir que o resultado do mês está disponível.</p></div><button className="button secondary" onClick={() => setDialog({ kind: "goal" })}>Planejar uma meta <Target size={17} /></button></div>
      </>}
      {view === "goals" && <>
        <div className="section-toolbar"><div className="goal-total" data-tour="goals-summary"><span>Registrado em {dateLabel(metrics.guardedAsOf)}</span><strong>{formatMoney(metrics.guarded)}</strong><small>Inclui saldos das metas arquivadas</small></div><button className="button primary" onClick={() => setDialog({ kind: "goal" })}><Plus size={18} /> Criar nova meta</button></div><div className="notice"><Info size={18} /><span>Os valores são registros informados por você, não saldos bancários verificados. Registrar uma movimentação não transfere dinheiro.</span></div><label className="checkbox show-archived"><input type="checkbox" checked={showArchived} onChange={e => setShowArchived(e.target.checked)} />Mostrar metas arquivadas</label>
        <div className="goals-grid">{state.goals.filter(g => showArchived || !g.archived).map(g => <article key={g.id} className={join("card goal-card", g.archived && "archived")}><div className="card-heading"><span className="icon-wash">{g.kind === "reserve" ? <ShieldCheck size={22} /> : <Target size={22} />}</span><span className="row-actions">{g.archived && <span className="status-pill">Arquivada</span>}<button className="icon-button" aria-label={`Editar meta ${g.name}`} onClick={() => setDialog({ kind: "goal", item: g })}><Pencil size={16} /></button><button className="icon-button" aria-label={`${g.archived ? "Reativar" : "Arquivar"} meta ${g.name}`} disabled={pending} onClick={() => void run(() => save("goal.archive", { id: g.id, archived: !g.archived }))}>{g.archived ? <RotateCcw size={16} /> : <Archive size={16} />}</button></span></div><GoalSummary state={state} goal={g} asOf={metrics.guardedAsOf} onMove={() => setDialog({ kind: "movement", goal: g })} /><button className="text-link history-toggle" onClick={() => setOpenedGoal(openedGoal === g.id ? null : g.id)}>{openedGoal === g.id ? "Ocultar" : "Ver"} histórico <ChevronDown size={15} /></button>{openedGoal === g.id && <div className="movement-history"><div><span><strong>Saldo inicial</strong><small>{dateLabel(g.initialDate)}</small></span><b>{formatMoney(g.initialAmount)}</b></div>{state.movements.filter(m => m.goalId === g.id).sort((a, b) => b.date.localeCompare(a.date)).map(m => <div key={m.id}><span><strong>{{ deposit: "Aporte", withdrawal: "Retirada", adjustment_in: "Ajuste positivo", adjustment_out: "Ajuste negativo" }[m.type]}</strong><small>{dateLabel(m.date)}{m.note ? ` · ${m.note}` : ""}</small></span><b>{m.type === "deposit" || m.type === "adjustment_in" ? "+" : "−"} {formatMoney(m.amount)}</b></div>)}</div>}</article>)}</div>{!state.goals.filter(g => showArchived || !g.archived).length && <div className="card"><Empty title="O que você quer construir?" text="Crie uma meta pessoal ou uma reserva de emergência. É possível começar sem ter nenhum valor guardado." action={() => setDialog({ kind: "goal" })} actionLabel="Criar primeira meta" /></div>}
      </>}
      {view === "learn" && <>
        <div className="tabs learn-tabs" data-tour="learn-guides" role="group" aria-label="Aprender">
          {[["guide","Guias para o dia a dia"],["simulator","Simulador"],["comparison","Comparação educativa"]].map(([key,label]) =>
            <button type="button" key={key} aria-pressed={learnTab === key} className={learnTab === key ? "selected" : ""} onClick={() => setLearnTab(key)}>{label}</button>)}
        </div>
        {learnTab === "guide" && <div className="education-grid">{EDUCATION.map((item, i) => <article className="card education-card" key={item.id}><div className="education-top"><span className="eyebrow">{item.theme}</span><span>0{i + 1}</span></div><h2>{item.title}</h2><p>{item.summary}</p><details><summary>Ver um exemplo <ChevronDown size={15} /></summary><p>{item.example}</p></details><a href={item.url} target="_blank" rel="noopener noreferrer" className="source-link">{item.sourceTitle}<ExternalLink size={13} /></a><small className="caption">Consultado em {dateLabel(item.consultedAt)}</small></article>)}</div>}
        {learnTab === "simulator" && <Simulator />}
        {learnTab === "comparison" && <EducationalComparison recorded={bettingSummary(state,month).amount} hasRecords={bettingSummary(state,month).records > 0} month={month} />}
      </>}
      <div hidden={view !== "assistant"}><FinancialChat key={[mode, month, state.profile.chatMessages, state.profile.chatMetrics].join("-")} month={month} account={mode === "account"} allowMessages={Boolean(state.profile.chatMessages)} allowMetrics={Boolean(state.profile.chatMetrics)}/></div>
      {view === "settings" && <div className="settings-grid" data-tour="settings"><section className="card"><div className="card-heading"><h2>Seu perfil</h2><button className="button secondary" onClick={() => setDialog({ kind: "profile" })}><Pencil size={15} /> Editar</button></div><dl className="number-list"><div><dt>Nome</dt><dd>{state.profile.name || "Não informado"}</dd></div><div><dt>Renda</dt><dd>{state.profile.incomeType === "fixed" ? "Fixa" : "Variável"}</dd></div><div><dt>Renda prevista</dt><dd>{state.profile.expectedIncome === null ? "Não informada" : formatMoney(state.profile.expectedIncome)}</dd></div><div><dt>Despesas essenciais estimadas</dt><dd>{state.profile.essentialExpenses === null ? "Não informadas" : formatMoney(state.profile.essentialExpenses)}</dd></div><div><dt>Objetivo</dt><dd>{state.profile.initialObjective || "Não informado"}</dd></div></dl><p className="fine-print">Valores de perfil são estimativas. Não substituem os lançamentos.</p></section>{mode === "demo" ? <section className="card"><h2>Privacidade na demonstração</h2><p>Os dados fictícios ficam neste navegador. Você pode exportá-los ou começar do zero.</p><button className="button secondary" onClick={() => void run(exportData)}><Download size={17} /> Exportar meus dados</button></section> : <PrivacyPanel profile={state.profile} provider={provider} pending={pending} save={(key, enabled) => run(() => save("profile.update", { [key]: enabled }))} />}<section className="card"><h2>{mode === "demo" ? "Gerenciar demonstração" : "Acesso e exclusão"}</h2>{mode === "demo" ? <><p>Reinicie os exemplos fictícios ou comece uma demonstração vazia. Essa ação substitui somente os dados locais deste modo.</p><div className="settings-actions"><button className="button secondary" onClick={() => setDialog({ kind: "confirm", title: "Reiniciar demonstração?", description: "Os registros locais serão substituídos pelos exemplos fictícios iniciais.", action: async () => { store.resetDemo(); setToast("Demonstração reiniciada."); } })}><RotateCcw size={16} /> Restaurar exemplos</button><button className="button secondary" onClick={() => setDialog({ kind: "confirm", title: "Começar demonstração vazia?", description: "Todos os registros da demonstração deste navegador serão removidos.", action: async () => { store.resetDemo(true); setToast("Demonstração vazia, pronta para começar."); } })}>Começar do zero</button><a href="/" className="text-link"><LogOut size={16} /> Sair da demonstração</a></div></> : <>{emailSecurity && <Link href="/conta/seguranca" className="text-link">Segurança da conta e sessões</Link>}<p>Sua sessão permite acessar os registros salvos no servidor. Ao terminar em um computador compartilhado, saia da conta.</p><button className="button secondary" disabled={pending} onClick={() => void run(async () => { const response = await fetch("/api/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }); if (!response.ok) throw new Error("Não foi possível sair. Tente novamente."); const data = await response.json(); window.location.assign(data.redirect); })}><LogOut size={16} /> Sair da conta</button></>}</section></div>}
  </Workspace>;
}


function Empty({ title, text, action, actionLabel }: { title: string; text: string; action?: () => void; actionLabel?: string }) {
  return <Feedback kind="empty" title={title} text={text}>{action && <button className="button secondary" onClick={action}>{actionLabel}<Plus size={16} /></button>}</Feedback>;
}
function Progress({ percent, alert = false }: { percent: number; alert?: boolean }) {
  return <div className={join("progress-track", alert && "alert")} role="progressbar" aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso"><span style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} /></div>;
}
function GoalSummary({ state, goal, asOf, onMove }: { state: FinanceState; goal: Goal; asOf: string; onMove: () => void }) {
  const progress = goalProgress(state, goal.id, asOf);
  return <div className="goal-summary"><span className="goal-kind">{goal.kind === "reserve" ? "Reserva de emergência" : "Objetivo pessoal"}</span><h3>{goal.name}</h3><div className="goal-amount"><strong>{formatMoney(progress.balance)}</strong><span>de {formatMoney(goal.target)}</span></div><Progress percent={progress.percent} /><div className="progress-caption"><span>{Math.round(progress.percent)}% do caminho</span><span>Faltam {formatMoney(progress.remaining)}</span></div>{goal.kind === "reserve" && <p className="fine-print">Alvo: {formatMoney(goal.essentialBase ?? 0)} de despesas essenciais × {goal.reserveMonths} meses.</p>}{goal.deadline && <p className="goal-deadline"><CalendarDays size={15} /> Prazo desejado: {dateLabel(goal.deadline)}</p>}{progress.monthlyNeeded !== null && progress.remaining > 0 && <p className="fine-print">Para alcançar o prazo: {formatMoney(progress.monthlyNeeded)}/mês. É uma referência, não uma confirmação de capacidade para aportar.</p>}<button className="button secondary" onClick={onMove} disabled={goal.archived}><Plus size={16} />{goal.archived ? "Reative para movimentar" : "Registrar movimentação"}</button><small className="caption">Posição em {dateLabel(asOf)}</small></div>;
}
function Simulator() {
  const [result, setResult] = useState<ReturnType<typeof simulate> | null>(null);
  const [error, setError] = useState("");
  const [rate, setRate] = useState("0");
  function calculate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); setError("");
    try { setResult(simulate({ initial: parseMoney(String(f.get("initial"))), monthly: parseMoney(String(f.get("monthly"))), months: Number(f.get("months")), annualRate: String(f.get("rate")) })); }
    catch (err) { setError(err instanceof Error ? err.message : "Confira os valores informados."); setResult(null); }
  }
  const maximum = result ? Math.max(...result.rows.map(r => r.balance), 1) : 1;
  return <div className="simulator"><section className="card simulator-form"><span className="eyebrow">SIMULAÇÃO EDUCATIVA</span><h2>Tempo, aportes e possibilidades.</h2><p>Explore o efeito de guardar ao longo do tempo com uma taxa hipotética escolhida por você.</p><form onSubmit={calculate}><div className="form-grid"><Field label="Capital inicial (R$)"><input name="initial" inputMode="decimal" required defaultValue="0,00" /></Field><Field label="Aporte mensal (R$)"><input name="monthly" inputMode="decimal" required defaultValue="100,00" /></Field></div><div className="form-grid"><Field label="Prazo em meses"><input name="months" type="number" min="0" max="600" step="1" required defaultValue="12" /></Field><Field label="Taxa anual efetiva hipotética (%)"><input name="rate" inputMode="decimal" required value={rate} onChange={e => setRate(e.target.value)} /></Field></div>{rate.trim().startsWith("-") && <div className="notice warning">Uma taxa negativa representa perda de valor no cenário. Deve ser maior que −100% ao ano.</div>}{error && <div className="notice error" role="alert">{error}</div>}<button className="button primary" type="submit">Simular cenário <TrendingUp size={18} /></button></form><p className="fine-print">Aportes no fim do mês. Taxa mensal equivalente: (1 + taxa anual)^(1/12) − 1. Cálculo com precisão decimal, sem acumular arredondamentos. Os valores exibidos são arredondados para centavos, com metade para cima.</p></section><section className="card simulator-result" aria-live="polite"><span className="eyebrow">SEU CENÁRIO</span>{result ? <><div className="simulator-number"><span>Saldo projetado</span><strong>{formatMoney(result.balance)}</strong></div><dl className="number-list"><div><dt>Total aportado</dt><dd>{formatMoney(result.contributed)}</dd></div><div><dt>{result.growth < 0 ? "Perda simulada" : "Rendimento simulado"}</dt><dd className={result.growth < 0 ? "red-text" : "green-text"}>{formatMoney(result.growth)}</dd></div></dl><div className="simulator-chart" aria-label="Evolução do saldo projetado; valores na tabela abaixo">{result.rows.filter((_, i, rows) => rows.length <= 24 || i % Math.ceil(rows.length / 24) === 0 || i === rows.length - 1).map(r => <div key={r.month} title={`Mês ${r.month}: ${formatMoney(r.balance)}`}><i style={{ height: `${Math.max(1, r.balance / maximum * 100)}%` }} /><small>{r.month}</small></div>)}</div><span className="caption">Meses do cenário</span></> : <Empty title="O que muda ao longo do tempo?" text="Preencha os valores ao lado e compare o total aportado com o saldo projetado." />}<div className="notice"><Info size={17} /><span><strong>Cenário hipotético; não representa garantia de retorno.</strong><br />Impostos, custos e inflação não estão incluídos.</span></div></section>{result && <section className="card simulator-table"><h2>Evolução mês a mês</h2><div className="table-scroll"><table className="data-table"><thead><tr><th>Mês</th><th className="numeric">Total aportado</th><th className="numeric">Rendimento / perda</th><th className="numeric">Saldo projetado</th></tr></thead><tbody>{result.rows.map(row => <tr key={row.month}><td>{row.month}</td><td className="numeric">{formatMoney(row.contributed)}</td><td className="numeric">{formatMoney(row.growth)}</td><td className="numeric money">{formatMoney(row.balance)}</td></tr>)}</tbody></table></div></section>}</div>;
}



