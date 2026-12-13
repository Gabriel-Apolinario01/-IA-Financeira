import Link from "next/link";
import {
  ArrowRight, ArrowUpRight, BookOpen, ChartNoAxesCombined, CircleDollarSign, Landmark,
  LayoutDashboard, List, MessagesSquare, ShieldCheck, Target,
} from "lucide-react";
import { Brand } from "./ui";

const features = [
  { icon: Landmark, title: "Contas e lançamentos", body: "Registre seus gastos à mão ou importe um extrato. Na sua conta, experimente o Open Finance simulado com uma instituição fictícia." },
  { icon: Target, title: "Planos de economia", body: "Descubra quanto uma mudança nos gastos pode representar ao longo do ano. Escolha uma meta e acompanhe seus aportes." },
  { icon: BookOpen, title: "Aprender no seu ritmo", body: "Escolha um guia para o seu objetivo, simule cenários e tire dúvidas com o assistente. Há respostas locais, mesmo sem IA externa." },
];

// Fixed illustration, independent of the visitor's workspace. Values in cents.
const example = [
  ["Jan", 335000, 308000], ["Fev", 430000, 285000], ["Mar", 380000, 335000],
  ["Abr", 465000, 300000], ["Mai", 410000, 345000], ["Jun", 520000, 375000],
] as const;

function Preview() {
  return <figure className="fp-preview">
    <div className="fp-preview-window" aria-hidden="true">
      <div className="fp-preview-rail">
        <LayoutDashboard size={17} /><List size={17} /><Landmark size={17} />
        <Target size={17} /><BookOpen size={17} /><MessagesSquare size={17} />
      </div>
      <div className="fp-preview-data">
        <div className="fp-preview-top"><strong>Visão geral</strong><span>Junho</span></div>
        <div className="fp-preview-total">
          <span><CircleDollarSign size={17} />Resultado do mês</span>
          <strong>R$ 1.450,00</strong>
        </div>
        <div className="fp-preview-key"><span>Receitas</span><span>Despesas</span></div>
        <svg viewBox="0 0 360 146" focusable="false">
          {[4, 42, 80, 118].map(y => <path key={y} d={`M0 ${y}h360`} stroke="var(--border)" />)}
          {example.map(([month, income, expense], index) =>
            <g key={month} transform={`translate(${index * 60 + 30},118)`}>
              <rect x="-17" y={-income / 5000} width="15" height={income / 5000} rx="4" fill="var(--green)" />
              <rect x="2" y={-expense / 5000} width="15" height={expense / 5000} rx="4" fill="var(--preview-out)" />
              <text y="22" textAnchor="middle" fill="var(--muted)" fontSize="13">{month}</text>
            </g>)}
        </svg>
      </div>
    </div>
    <figcaption>Exemplo com dados fictícios<span className="sr-only">. Em junho, R$ 5.200 de receitas e R$ 3.750 de despesas. Resultado positivo de R$ 1.450.</span></figcaption>
  </figure>;
}

export function Landing() {
  return <div className="landing fp-public fp-home">
    <header className="fp-home-nav">
      <a href="#inicio" aria-label="FinPilot, início"><Brand /></a>
      <nav aria-label="Conheça o FinPilot">
        <a href="#como-funciona">Como funciona</a>
        <a href="#privacidade">Privacidade</a>
        <Link href="/login" prefetch={false} className="fp-home-action">Entrar <ArrowUpRight size={17} /></Link>
      </nav>
    </header>
    <main id="inicio">
      <section className="fp-home-hero">
        <div className="fp-home-copy">
          <span><ChartNoAxesCombined size={19} />Organização financeira pessoal</span>
          <h1>Seu dinheiro,<br /> mês a mês.</h1>
          <p>Veja o que entrou, entenda para onde foi e planeje o próximo passo. Com suas contas e metas no mesmo lugar.</p>
          {/* Reload the document so the workspace initializes in demo mode. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="fp-home-action" href="/?mode=demo">Experimentar demonstração <ArrowRight size={18} /></a>
          <small>Sem cadastro ou conexão bancária.</small>
        </div>
        <Preview />
      </section>
      <section id="como-funciona" className="fp-home-features" aria-label="Como funciona">
        {features.map(({ icon: Icon, title, body }) => <article key={title}>
          <Icon size={26} strokeWidth={1.65} />
          <h2>{title}</h2>
          <p>{body}</p>
        </article>)}
      </section>
      <section id="privacidade" className="fp-home-privacy">
        <ShieldCheck size={35} strokeWidth={1.5} />
        <div><h2>Você escolhe o que compartilhar.</h2>
          <p>Gerencie permissões, revogue conexões e solicite a exportação ou exclusão dos seus dados. O FinPilot não movimenta dinheiro.</p></div>
        <Link href="/login" prefetch={false} className="fp-home-action">Começar <ArrowRight size={18} /></Link>
      </section>
    </main>
    <footer><Brand small /><a href="#inicio">Voltar ao início</a></footer>
  </div>;
}
