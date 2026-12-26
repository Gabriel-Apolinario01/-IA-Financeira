"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { executeFinanceCommand } from "./imports";
import { demoState, emptyState } from "./demo";
import { ACCOUNT_REFRESH_CHANNEL, sentByThisPage } from "./account-session";
import type { Command, FinanceState } from "./types";

export type AppMode = "landing" | "demo" | "account";
const DEMO_KEY = "ia-financeira:demo:v1";
export const uid = () => crypto.randomUUID();
type StateResponse = { state: FinanceState; revision: number; generation: string; identity?: { displayName?: string; localPreview?: boolean }; error?: string };

export function useFinance() {
  const [mode, setMode] = useState<AppMode>("landing");
  const [state, setState] = useState<FinanceState>(() => emptyState());
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [privacyPending, setPrivacyPending] = useState(false);
  const [localPreview, setLocalPreview] = useState(false);
  const [accountName, setAccountName] = useState("");
  const stateRef = useRef(state);
  const demoSnapshot = useRef<string | null>(null);
  const revisionRef = useRef(0);
  const generationRef = useRef("");
  const [workspaceGeneration, setWorkspaceGeneration] = useState("");
  const savingRef = useRef(false);
  const apply = useCallback((next: FinanceState, revision?: number, generation?: string) => {
    stateRef.current = next;
    setState(next);
    if (revision !== undefined) revisionRef.current = revision;
    if (generation !== undefined) {
      generationRef.current = generation;
      setWorkspaceGeneration(generation);
    }
  }, []);
  const clearAccount = useCallback(() => {
    apply(emptyState(), 0, "");
    setAccountName("");
    setLocalPreview(false);
  }, [apply]);
  const loadAccount = useCallback(async (previousGeneration?: string) => {
    const response = await fetch("/api/state", { credentials: "same-origin", cache: "no-store" });
    const data = await response.json() as StateResponse;
    setPrivacyPending(response.status === 409);
    if (response.status === 409) { clearAccount(); return; }
    if (!response.ok) {
      const message = response.status === 401 ? "Entre com sua conta para acessar seus registros. A demonstração continua disponível." : data.error || "Não foi possível carregar os dados. Tente novamente.";
      if (response.status === 401 || response.status === 403) {
        clearAccount();
        setError(message);
      }
      throw new Error(message);
    }
    if (previousGeneration && data.generation !== previousGeneration) {
      clearAccount();
      setLoading(true);
      window.location.reload();
      return;
    }
    apply(data.state, data.revision, data.generation);
    setAccountName(data.identity?.displayName ?? "");
    setLocalPreview(Boolean(data.identity?.localPreview));
  }, [apply, clearAccount]);
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("mode");
    const initial: AppMode = requested === "account" ? "account" : requested === "demo" ? "demo" : "landing";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Browser storage and identity mode are restored after SSR hydration.
    setMode(initial);
    async function initialize() {
      try {
        if (initial === "account") await loadAccount();
        if (initial === "demo") {
          const saved = localStorage.getItem(DEMO_KEY);
          demoSnapshot.current = saved;
          if (saved) {
            try {
              const parsed = JSON.parse(saved);
              if (!parsed.profile || !Array.isArray(parsed.transactions) || !Array.isArray(parsed.goals)) throw new Error("Dados inválidos");
              apply(parsed);
            } catch {
              apply(demoState());
              setError("Os dados locais da demonstração foram recuperados para o exemplo inicial.");
            }
          } else apply(demoState());
        }
      } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível abrir a conta."); }
      finally { setLoading(false); }
    }
    void initialize();
  }, [apply, loadAccount]);
  useEffect(() => {
    if (mode !== "demo") return;
    // A reset in another tab must also discard previews and open editors here.
    const check = () => {
      try {
        if (localStorage.getItem(DEMO_KEY) !== demoSnapshot.current) window.location.reload();
      } catch { /* Storage unavailable. The next write will fail closed. */ }
    };
    const changed = (event: StorageEvent) => {
      if (event.key === DEMO_KEY || event.key === null) check();
    };
    window.addEventListener("storage", changed);
    window.addEventListener("pageshow", check);
    check();
    return () => {
      window.removeEventListener("storage", changed);
      window.removeEventListener("pageshow", check);
    };
  }, [mode]);
  const persistDemo = useCallback(async (next: FinanceState, expected: string | null) => {
    const write = () => {
      if (localStorage.getItem(DEMO_KEY) !== expected) {
        throw new Error("A demonstração mudou em outra aba. Atualize a página antes de salvar.");
      }
      const snapshot = JSON.stringify(next);
      try { localStorage.setItem(DEMO_KEY, snapshot); }
      catch { throw new Error("O navegador não permitiu salvar a demonstração. Libere o armazenamento local e tente novamente."); }
      demoSnapshot.current = snapshot;
      apply(next);
    };
    if (navigator.locks) await navigator.locks.request(DEMO_KEY, write);
    else write();
  }, [apply]);
  useEffect(() => {
    if (mode !== 'account') return;
    const refresh = () => {
      clearAccount();
      setLoading(true);
      window.location.reload();
    };
    const restored = (event: PageTransitionEvent) => { if (event.persisted) refresh(); };
    const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel(ACCOUNT_REFRESH_CHANNEL) : null;
    channel?.addEventListener('message', event => { if (!sentByThisPage(event)) refresh(); });
    window.addEventListener('pageshow', restored);
    return () => { channel?.close(); window.removeEventListener('pageshow', restored); };
  }, [mode, clearAccount]);
  const enterDemo = useCallback(() => {
    setError("");
    setAccountName("");
    let next = demoState();
    try {
      demoSnapshot.current = localStorage.getItem(DEMO_KEY);
      if (demoSnapshot.current) next = JSON.parse(demoSnapshot.current);
    } catch { /* Recover the public example. */ }
    apply(next);
    setMode("demo");
    window.history.pushState({}, "", "/?mode=demo");
  }, [apply]);
  const send = useCallback(async (type: string, payload: Record<string, unknown>, commandId = uid()) => {
    if (savingRef.current) throw new Error("Aguarde a gravação em andamento.");
    savingRef.current = true;
    setPending(true);
    const command: Command = { id: commandId, type, payload };
    try {
      if (mode === "demo") {
        const expected = demoSnapshot.current;
        const next = await executeFinanceCommand(stateRef.current, command);
        await persistDemo(next, expected);
        return next;
      }
      if (mode !== "account") throw new Error("Abra uma demonstração ou entre em sua conta.");
      const response = await fetch("/api/command", {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command, revision: revisionRef.current, generation: generationRef.current }),
      });
      const data = await response.json() as StateResponse;
      if (response.status === 401 || response.status === 403 || response.status === 409) {
        await loadAccount(generationRef.current);
        if (response.status !== 409) throw new Error(data.error || "Entre novamente para acessar sua conta.");
        throw new Error("Seus dados foram atualizados em outra janela. Revise os valores carregados e tente salvar novamente.");
      }
      if (!response.ok) throw new Error(data.error || "Não foi possível salvar. Seus dados anteriores foram preservados.");
      apply(data.state, data.revision, data.generation);
      return data.state as FinanceState;
    } finally { savingRef.current = false; setPending(false); }
  }, [apply, mode, loadAccount, persistDemo]);
  const resetDemo = useCallback((blank = false) =>
    persistDemo(blank ? emptyState() : demoState(), demoSnapshot.current), [persistDemo]);
  return { privacyPending, workspaceGeneration, state, mode, loading, pending, error, localPreview, accountName, clearAccount, send, enterDemo, resetDemo, loadAccount, setError };
}
