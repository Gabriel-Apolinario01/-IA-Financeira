"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeftRight, BookOpen, ChevronRight, Landmark, LayoutGrid, Menu, Monitor,
  Moon, PanelLeftClose, PanelLeftOpen, Pencil, PiggyBank, Settings, ShieldCheck,
  Sparkles, Sun, Target, X,
} from "lucide-react";
import Link from "next/link";
import type { TourView } from "@/lib/tour-steps";
import { Brand } from "./ui";

const pages = {
  overview: { label: "Visão geral", icon: LayoutGrid, caption: "Acompanhe o mês e o progresso das suas metas." },
  transactions: { label: "Lançamentos", icon: ArrowLeftRight, caption: "Revise entradas, saídas e compromissos." },
  accounts: { label: "Contas", icon: Landmark, caption: "Gerencie as conexões bancárias e as permissões de leitura." },
  savings: { label: "Economizar", icon: PiggyBank, caption: "Simule ajustes nas despesas do mês." },
  goals: { label: "Metas", icon: Target, caption: "Acompanhe o que já guardou para cada objetivo." },
  learn: { label: "Aprender", icon: BookOpen, caption: "Explore guias, análises e simuladores." },
  settings: { label: "Configurações", icon: Settings, caption: "Gerencie seu perfil, sua privacidade e seus dados." },
} satisfies Record<TourView | "accounts", { label: string; icon: typeof LayoutGrid; caption: string }>;

export type View = keyof typeof pages;
export function isView(value: string | null): value is View {
  return value !== null && Object.hasOwn(pages, value);
}

const themes = {
  system: { label: "Sistema", icon: Monitor },
  light: { label: "Claro", icon: Sun },
  dark: { label: "Escuro", icon: Moon },
};
type Theme = keyof typeof themes;
const themeOptions: Theme[] = ["system", "light", "dark"];

function Home({ mobile = false }: { mobile?: boolean }) {
  // A full navigation exits the current mode even when the pathname is already "/".
  // eslint-disable-next-line @next/next/no-html-link-for-pages
  return <a href="/" className={mobile ? "fp-mobile-brand" : undefined} aria-label="FinPilot, início"><Brand /></a>;
}

function useAppearance() {
  const [theme, setTheme] = useState<Theme>("system");
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("finpilot.theme");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Restore local preferences after hydration.
      if (saved === "light" || saved === "dark") setTheme(saved);
      setCompact(localStorage.getItem("finpilot.compact") === "true");
    } catch { /* Preferences are optional in private browsing. */ }
  }, []);
  function save(key: string, value: string) {
    try { localStorage.setItem("finpilot." + key, value); } catch { /* Keep in-memory state. */ }
  }
  return {
    theme, compact,
    choose(next: Theme) { setTheme(next); save("theme", next); },
    toggle() { setCompact(!compact); save("compact", String(!compact)); },
  };
}

function ThemePicker({ theme, choose }: { theme: Theme; choose: (theme: Theme) => void }) {
  const Icon = themes[theme].icon;
  return <label className="fp-tool fp-theme" title={"Tema · " + themes[theme].label}>
    <Icon size={18} />
    <select aria-label="Tema" value={theme} onChange={e => choose(e.target.value as Theme)}>
      {themeOptions.map(id => <option value={id} key={id}>{themes[id].label}</option>)}
    </select>
  </label>;
}

type ShellProps = {
  view: View;
  navigate: (page: View) => void;
  user: string;
  demo: boolean;
  local: boolean;
  security: boolean;
  edit: () => void;
  chat: () => void;
  inChat: boolean;
  help: ReactNode;
  actions: ReactNode;
  children: ReactNode;
  overlay: ReactNode;
};

export function Workspace({ view, navigate, user, demo, local, security, edit, chat, inChat, help, actions, children, overlay }: ShellProps) {
  const { theme, compact, toggle, choose } = useAppearance();
  const drawer = useRef<HTMLDialogElement>(null);
  const page = pages[view];
  const status = demo ? "Dados fictícios" : local ? "Teste local" : "Conta pessoal";
  const title = inChat ? "Assistente" : page.label;

  function act(action: () => void) {
    drawer.current?.close();
    action();
  }

  function item(id: View) {
    const { label, icon: Icon } = pages[id];
    const active = id === view && !inChat;
    return <button key={id} type="button" className="fp-link" aria-label={label} title={label}
      data-tour={"nav-" + id} aria-current={active ? "page" : undefined} onClick={() => act(() => navigate(id))}>
      <Icon size={19} /><span>{label}</span>
    </button>;
  }

  function navigation(mobile: boolean) {
    return <>
      <div className="fp-brandline">
        <Home />
        {mobile && <button className="fp-tool" aria-label="Fechar menu" onClick={() => drawer.current?.close()}><X size={20} /></button>}
      </div>
      <nav className="fp-nav" aria-label="Navegação principal">
        <div className="fp-group">
          <p>Meu espaço</p>
          {item("overview")}{item("transactions")}{item("accounts")}
        </div>
        <div className="fp-group">
          <p>Planejamento</p>
          {item("savings")}{item("goals")}{item("learn")}
          <button className="fp-link" title="Assistente" aria-label="Assistente"
            aria-current={inChat ? "page" : undefined} onClick={() => act(chat)}>
            <Sparkles size={19} /><span>Assistente</span>
          </button>
        </div>
        <div className="fp-group fp-tail">
          {security && <Link className="fp-link" prefetch={false} href="/conta/seguranca" title="Segurança" aria-label="Segurança">
            <ShieldCheck size={19} /><span>Segurança</span>
          </Link>}
          {item("settings")}
        </div>
      </nav>
      <button className="fp-user" onClick={() => act(edit)} aria-label="Editar perfil" title="Editar perfil">
        <span className="fp-initial">{user.slice(0, 1).toUpperCase() || "F"}</span>
        <span><strong>{user || "Meu perfil"}</strong><small>{demo ? "Demonstração" : status}</small></span>
        <Pencil size={15} />
      </button>
    </>;
  }

  const collapseLabel = compact ? "Expandir menu" : "Recolher menu";
  return <div className="fp-shell" data-compact={compact} data-theme={theme}>
    <a href="#main-content" className="fp-skip">Ir ao conteúdo</a>
    <aside className="fp-sidebar" id="fp-sidebar">{navigation(false)}</aside>
    <dialog className="fp-drawer" ref={drawer} aria-label="Menu principal"
      onClick={e => { if (e.target === drawer.current) drawer.current?.close(); }}>
      <div>{navigation(true)}</div>
    </dialog>
    <header className="fp-header">
      <button className="fp-tool fp-collapse" onClick={toggle} title={collapseLabel}
        aria-expanded={!compact} aria-controls="fp-sidebar" aria-label={collapseLabel}>
        {compact ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
      </button>
      <div className="fp-trail">Meu espaço <ChevronRight size={14} /><strong>{title}</strong></div>
      <button className="fp-tool fp-open" aria-label="Abrir menu" onClick={() => drawer.current?.showModal()}><Menu size={21} /></button>
      <Home mobile />
      <div className="fp-controls">
        <span className="fp-status">{status}</span>
        <ThemePicker theme={theme} choose={choose} />
        {help}
        <button className="fp-tool fp-settings" aria-label="Configurações" onClick={() => navigate("settings")}><Settings size={18} /></button>
      </div>
    </header>
    <main id="main-content" tabIndex={-1} className="fp-content">
      <div className="fp-page">
        <div className="fp-title">
          {/* Mobile tour fallback for destinations inside the closed drawer. */}
          <h1 data-tour={view === "savings" || view === "learn" ? "nav-" + view : undefined}>{title}</h1>
          <span className="fp-status">{status}</span>
          <p>{inChat ? "Chat financeiro para dúvidas educativas." : page.caption}</p>
        </div>
        {actions && <div className="fp-actions">{actions}</div>}
      </div>
      {children}
      <footer className="fp-foot">
        <span>{demo ? "Dados fictícios salvos neste navegador." : local ? "Ambiente local com identidade de teste." : "Valores em reais."}</span>
        {demo ? <Link prefetch={false} href="/login">Criar meu espaço</Link> :
          <button onClick={() => navigate("settings")}>Privacidade e dados</button>}
      </footer>
    </main>
    <nav className="fp-dock" aria-label="Navegação móvel">{item("overview")}{item("transactions")}{item("accounts")}{item("goals")}</nav>
    {overlay}
  </div>;
}
