import type { ReactNode } from "react";
import Link from "next/link";
import { CircleHelp, Download, LogOut, Pencil, RotateCcw, ShieldCheck, UserRound } from "lucide-react";
import type { Profile } from "@/lib/types";
import { formatMoney } from "@/lib/finance";

type Props = {
  profile: Profile;
  displayName: string;
  appearance: ReactNode;
  privacy: ReactNode;
  security: boolean;
  pending: boolean;
  edit: () => void;
  help: () => void;
  logout: () => void;
  download: () => void;
  reset: (empty: boolean) => void;
};

export function SettingsPage({ profile, displayName, appearance, privacy, security, pending, edit, help, logout, download, reset }: Props) {
  const fields = [
    ["Nome", displayName || "Não informado"],
    ["Renda", profile.incomeType === "fixed" ? "Fixa" : "Variável"],
    ["Renda prevista", profile.expectedIncome === null ? "Não informada" : formatMoney(profile.expectedIncome)],
    ["Despesas essenciais estimadas", profile.essentialExpenses === null ? "Não informadas" : formatMoney(profile.essentialExpenses)],
    ["Objetivo", profile.initialObjective || "Não informado"],
  ];
  return <div className="fp-preferences" data-tour="settings">
    <nav aria-label="Seções de configurações">
      <a href="#fp-profile">Perfil</a>
      <a href="#fp-appearance">Aparência</a>
      <a href="#fp-access">Acesso</a>
      <a href="#fp-privacy">Privacidade</a>
      <a href="#fp-data">Dados</a>
    </nav>
    <div>
      <section className="card" id="fp-profile">
        <header><h2><UserRound size={19} />Seu perfil</h2>
          <button className="text-link" onClick={edit}><Pencil size={15} />Editar</button>
        </header>
        <dl>{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <p>Estimativas de perfil ficam fora dos lançamentos.</p>
      </section>
      <section className="card" id="fp-appearance">
        <h2>Aparência</h2>
        {appearance}
        <p>A preferência de tema vale para este navegador.</p>
      </section>
      <section className="card" id="fp-access">
        <h2><ShieldCheck size={19} />{privacy ? "Acesso e segurança" : "Acesso à demonstração"}</h2>
        {security && <Link prefetch={false} href="/conta/seguranca" className="text-link">Segurança da conta e sessões</Link>}
        {privacy ? <>
          <p>Saia da conta ao terminar em um dispositivo compartilhado.</p>
          <button className="button secondary" disabled={pending} onClick={logout}><LogOut size={16} />Sair da conta</button>
        </> : <>
          <p>Os exemplos ficam neste navegador, separados da conta pessoal.</p>
          {/* A full document navigation closes demo mode. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/" className="button secondary"><LogOut size={16} />Sair da demonstração</a>
        </>}
        <button className="text-link" disabled={pending} onClick={help}><CircleHelp size={16} />Ajuda desta tela</button>
      </section>
    </div>
    <div>
      {privacy || <>
        <section className="card" id="fp-privacy">
          <h2>Privacidade na demonstração</h2>
          <p>Baixe uma cópia dos dados fictícios em JSON antes de trocar os exemplos.</p>
          <button className="button primary" onClick={download}><Download size={17} />Exportar meus dados</button>
        </section>
        <section className="card" id="fp-data">
          <h2>Gerenciar demonstração</h2>
          <p>Estas ações substituem apenas os registros locais da demonstração. Você ainda poderá cancelar antes de confirmar.</p>
          <div className="fp-reset">
            <button className="button secondary" onClick={() => reset(false)}><RotateCcw size={16} />Restaurar exemplos</button>
            <button className="button secondary" onClick={() => reset(true)}>Começar do zero</button>
          </div>
        </section>
      </>}
    </div>
  </div>;
}
