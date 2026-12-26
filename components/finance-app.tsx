"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from 'next/link';
import { FileUp, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, ExternalLink, Leaf, Landmark, Plus, X } from "lucide-react";
import { currentMonth, monthMetrics, bettingSummary, todayISO } from "@/lib/finance";
import { answerEducation } from "@/lib/education";
import { uid, useFinance } from "@/lib/client-store";
import { resolveProfileName } from "@/lib/profile-name";
import { notifyAccountChanged } from "@/lib/account-session";

import { FinanceDialog, type DialogSpec } from "./finance-dialog";

import { BankAccounts } from "./bank-accounts";
import { EducationalComparison } from "./educational-comparison";
import { ImportPanel } from "./import-panel";
import { GuidedTour, type GuidedTourHandle } from "./guided-tour";
import { TourHelpMenu } from "./tour-help-menu";
import { PrivacyPanel } from './privacy-panel';
import { FinancialChat } from "./financial-chat";
import { SettingsPage } from "./finpilot/settings";
import { Workspace, isView, ThemeOptions, type View } from "./finpilot/workspace";
import { Learning } from "./finpilot/learning";
import { Landing } from "./finpilot/landing";
import { Dashboard } from "./finpilot/dashboard";
import { Savings } from "./finpilot/savings";
import { Goals } from "./finpilot/goals";
import { Plan } from "./finpilot/plan";
import { Ledger } from "./finpilot/ledger";
import { BankPlanning } from "./finpilot/bank-review";
import { useBankView } from "./finpilot/bank-view";
import { shiftMonth, type RecordFilter } from "./finpilot/overview-data";
import { Brand, Feedback } from "./finpilot/ui";
const monthLabel = (month: string) => new Date(`${month}-15T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
const LOGIN = "/login";

export default function FinanceApp({ provider, documentVision, emailSecurity, bankProfile }: { bankProfile?: string; emailSecurity: boolean; provider: "Groq" | "OpenAI"; documentVision: boolean }) {
  const tour = useRef<GuidedTourHandle>(null);
  const store = useFinance();
  const { state, mode, loading, pending, send } = store;
  const accountName = mode === "account" && emailSecurity ? store.accountName.trim() : "";
  const displayName = resolveProfileName(state.profile.name, accountName);

  const [view, setView] = useState<View>("overview");
  const [month, setMonth] = useState(currentMonth());
  const [dialog, setDialog] = useState<DialogSpec | null>(null);
  const [toast, setToast] = useState("");
  const [tab, setTab] = useState("records");
  const [recordFilter, setRecordFilter] = useState<RecordFilter & { month?: string }>({});
  const initialFilter = recordFilter.month === month ? recordFilter : {};
  const [importOpen, setImportOpen] = useState(false);
  const bank = useBankView(bankProfile && mode === "account" && !loading && !store.error && !store.privacyPending &&
    (view === "overview" || view === "transactions" || view === "savings" || view === "goals") ? store.workspaceGeneration : "", bankProfile);
  const [learnTab, setLearnTab] = useState("guide");
  const [question, setQuestion] = useState("Como posso organizar este mês?");
  const [askedQuestion, setAskedQuestion] = useState("Como posso organizar este mês?");
  const [remoteDiagnosis, setRemoteDiagnosis] = useState<(Omit<ReturnType<typeof answerEducation>, "mode"> & { mode: "rules" | "assisted"; providerFallback?: boolean }) | null>(null);
  const [diagnosisPending, setDiagnosisPending] = useState(false);
  const [diagnosisNotice, setDiagnosisNotice] = useState("");
  const diagnosisRequest = useRef(0);
  const [appError, setAppError] = useState("");
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("view");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Synchronize the initial browser URL only after hydration.
    if (isView(id)) setView(id);
  }, []);
  useEffect(() => { if (!toast) return; const timeout = window.setTimeout(() => setToast(""), 4200); return () => window.clearTimeout(timeout); }, [toast]);
  const metrics = useMemo(() => monthMetrics(state, month), [state, month]);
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
  function openImport() {
    navigate("transactions");
    setImportOpen(true);
    setTab("import");
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('[data-tour="document-entry"]')?.focus());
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
    const link = document.createElement("a"); link.href = url; link.download = `finpilot-${mode}-${todayISO()}.json`; link.click(); URL.revokeObjectURL(url); setToast("Exportação preparada.");
  }
  if (loading) return <main className="fp-wait"><Brand /><Feedback kind="loading" title="Carregando seu espaço…" /></main>;
  if (mode === "account" && store.privacyPending) return <main className="fp-public fp-resume"><Brand /><h1>Retomar exclusão</h1><PrivacyPanel profile={state.profile} provider={provider} pending={true} save={async () => {}} /></main>;
  if (mode === "landing") return <Landing />;
  function previewAfterSessionLoss() {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Discard the whole private document and its open dialogs.
    window.location.assign("/?mode=demo");
  }
  if (mode === "account" && store.error) return <main className="fp-public access-screen"><Brand /><h1>Vamos abrir seu espaço.</h1><Feedback kind="error" title={store.error} /><p>Entre novamente para acessar os registros salvos na sua conta.</p><div className="hero-actions"><a href={LOGIN} className="button primary">Ir para o login</a><button className="button secondary" onClick={previewAfterSessionLoss}>Abrir a prévia</button></div></main>;
  const canPickMonth = view !== "settings" && view !== "learn";
  const addTransaction = () => setDialog({ kind: "transaction" });
  return <Workspace
    view={view} user={displayName} demo={mode === "demo"} local={store.localPreview}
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
      {dialog && <FinanceDialog key={JSON.stringify([dialog.kind, "item" in dialog ? dialog.item?.id : "goal" in dialog ? dialog.goal.id : null])} spec={dialog} state={state} accountName={accountName} month={month} pending={pending} close={() => { if (!pending) setDialog(null); }} save={save} />}
      {toast && <div className="toast" role="status"><CheckCircle2 size={18} /><span>{toast}</span><button className="icon-button" aria-label="Fechar confirmação" onClick={() => setToast("")}><X size={15} /></button></div>}
    </>}
  >
      <GuidedTour bankProfile={bankProfile} ref={tour} account={mode === "account"} view={view} disabled={pending || !!dialog} navigate={navigate} />
      {(appError || store.error) && <Feedback kind="error" title={appError || store.error}>
        <button className="icon-button" aria-label="Fechar aviso" onClick={() => { setAppError(""); store.setError(""); }}>
          <X size={17} />
        </button>
      </Feedback>}
      {view === "overview" && !state.profile.onboardingDone && <section className="fp-start">
        <span className="fp-emblem"><Leaf size={23} /></span>
        <div><h2>Por onde quer começar?</h2>
          <p>{mode === "account" && displayName && <>Olá, {displayName}! </>}Defina um objetivo ou registre seu primeiro lançamento. Conectar uma conta é opcional.</p></div>
        <button className="button primary" onClick={() => setDialog({ kind: "profile" })}>Configurar meu perfil</button>
        <button className="text-link" disabled={pending} onClick={() => void run(() => save("profile.update", { onboardingDone: true }))}>Agora não</button>
      </section>}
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
        <div data-tour="accounts"><BankAccounts importFile={openImport} key={month + store.workspaceGeneration} generation={store.workspaceGeneration} month={month} /></div>}
      {view === "accounts" && mode === "demo" &&
        <section className="card" data-tour="accounts">
          <Feedback kind="empty" icon={Landmark} title="Minhas contas bancárias"
            text="Os exemplos desta demonstração ficam no navegador. Entre na sua conta para ver as conexões disponíveis.">
            <div className="fp-bank-tools">
              <Link href="/login" prefetch={false} className="button primary">Entrar para conectar <ChevronRight size={16} /></Link>
              <button className="button secondary" onClick={openImport}><FileUp size={16} />Importar extrato</button>
            </div>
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
        {(tab === "budget" || tab === "debts") && <Plan state={state} month={month} tab={tab} pending={pending}
          open={setDialog} remove={confirmDelete} />}
      </>}
      {(view === "savings" || view === "goals" || view === "overview" || (view === "transactions" && tab === "budget")) &&
        <BankPlanning bank={bank} state={state} month={month} review={() => openRecords({ source: "bank" })} />}
      {view === "savings" && <Savings state={state} month={month} pending={pending} open={setDialog}
        save={(type, payload) => void run(() => save(type, payload))}
        plan={target => { navigate("transactions"); setTab(target); }} />}
      {view === "goals" && <Goals state={state} month={month} pending={pending} open={setDialog}
        save={(type, payload) => void run(() => save(type, payload))} />}
      {view === "learn" && <Learning key={store.workspaceGeneration} tab={learnTab} change={setLearnTab}
        comparison={learnTab === "comparison" && <EducationalComparison recorded={bettingSummary(state,month).amount}
          hasRecords={bettingSummary(state,month).records > 0} month={month} />} />}
      <div hidden={view !== "assistant"}><FinancialChat generation={store.workspaceGeneration} key={[mode, store.workspaceGeneration, month, state.profile.chatMessages, state.profile.chatMetrics].join("-")} month={month} account={mode === "account"} allowMessages={Boolean(state.profile.chatMessages)} allowMetrics={Boolean(state.profile.chatMetrics)}/></div>
      {view === "settings" && <SettingsPage profile={state.profile} displayName={displayName} pending={pending}
        security={mode === "account" && emailSecurity}
        appearance={<ThemeOptions />}
        edit={() => setDialog({ kind: "profile" })}
        help={() => tour.current?.start("context")}
        privacy={mode === "account" && <PrivacyPanel profile={state.profile} provider={provider} pending={pending}
          save={(key, enabled) => run(() => save("profile.update", { [key]: enabled }))} />}
        download={() => void run(exportData)}
        reset={empty => setDialog({
          kind: "confirm", destructive: true,
          title: empty ? "Começar demonstração vazia?" : "Reiniciar demonstração?",
          description: empty ? "Todos os registros da demonstração deste navegador serão removidos." :
            "Os registros locais serão substituídos pelos exemplos fictícios iniciais.",
          action: async () => {
            await store.resetDemo(empty);
            setToast(empty ? "Demonstração vazia, pronta para começar." : "Demonstração reiniciada.");
          },
        })}
        logout={() => void run(async () => {
          const response = await fetch("/api/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
          if (!response.ok) throw new Error("Não foi possível sair. Tente novamente.");
          const data = await response.json();
          store.clearAccount();
          notifyAccountChanged();
          window.location.replace(data.redirect);
        })}
      />}
  </Workspace>;
}
