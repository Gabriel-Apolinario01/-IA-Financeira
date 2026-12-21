"use client";
import Link from "next/link";
import { FactorFields } from './factor-fields';
import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, LockKeyhole, ShieldCheck } from "lucide-react";
import { Brand } from "./finpilot/ui";
import { notifyAccountChanged } from "@/lib/account-session";

export default function LoginPage({ emailEnabled, microsoftEnabled, emailFlows, verificationRequired }: {
  emailEnabled: boolean; microsoftEnabled: boolean; emailFlows: boolean; verificationRequired: boolean;
}) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [challenge, setChallenge] = useState(false);
  const [factor, setFactor] = useState('totp');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setMessage("");
    if (creating && password !== confirmation) { setMessage("As senhas não coincidem."); return; }
    setPending(true);
    try {
      const response = await fetch(challenge ? '/api/security' : `/api/auth/${creating ? 'sign-up' : 'sign-in'}/email`, {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(challenge ? { action: 'challenge', factor, code: new FormData(event.currentTarget).get('code') }
          : { email: email.trim(), password, ...(creating ? { name: name.trim() } : {}) }),
      });
      if (!response.ok) {
        setMessage(response.status === 429 ? "Muitas tentativas. Aguarde alguns minutos antes de tentar novamente."
          : response.status >= 500 ? "O acesso está indisponível no momento. Tente novamente mais tarde."
          : challenge ? "Código inválido, usado ou desafio expirado. Tente o próximo código ou reinicie o login."
          : response.status === 403 && verificationRequired ? "Confira a senha e confirme seu endereço de e-mail para entrar."
          : creating ? "Não foi possível criar o acesso. Confira os dados; se já possui uma conta, use Entrar."
          : "E-mail ou senha inválidos. Confira os dados e tente novamente.");
        return;
      }
      setPassword(""); setConfirmation("");
      if (!challenge && (await response.json()).secondFactorRequired) { setChallenge(true); return; }
      if (creating && verificationRequired) {
        setCreating(false);
        setMessage("Confirme seu endereço para entrar. Se necessário, solicite outro link de verificação.");
        return;
      }
      notifyAccountChanged();
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Request a fresh document with the session cookie.
      window.location.assign('/?mode=account');
    } catch { setMessage("Não foi possível conectar. Confira sua conexão e tente novamente."); }
    finally { setPending(false); }
  }

  return <main className="fp-public fp-auth">
    <header className="fp-auth-nav">
      <Link href="/" prefetch={false} aria-label="FinPilot, início"><Brand /></Link>
      <Link href="/" prefetch={false} className="text-link"><ArrowLeft size={16} /> Página inicial</Link>
    </header>
    <section className="fp-auth-body">
      <aside className="fp-auth-intro">
        <div className="fp-auth-art">
          <strong>Seu mês em foco.<br />Seus planos à vista.</strong>
          <p>Organize os gastos de hoje e acompanhe o caminho até suas metas.</p>
          <svg aria-hidden="true" viewBox="0 0 500 224" preserveAspectRatio="xMidYMax slice">
            {Array.from({ length: 22 }, (_, i) =>
              <path key={i} stroke="#8be4bd" opacity={0.62 - i * .023} fill="none"
                d={`M-12 ${167+i*3} C130 ${165+i*5} 132 ${26+i*6} 275 ${89+i*6} S440 ${16+i*9} 534 ${10+i*6}`} />)}
            <circle cx="275" cy="89" r="14" fill="#ace9ce" opacity=".25" />
            <circle cx="275" cy="89" r="6" fill="#cffbdd" />
          </svg>
        </div>
        <div className="fp-auth-privacy"><ShieldCheck size={20} /><span>As conexões de teste são apenas para leitura. O FinPilot não movimenta seu dinheiro.</span></div>
      </aside>
      <div className="login-card">
        <h1><LockKeyhole size={21} aria-hidden="true" />{challenge ? "Confirme o segundo fator" : creating ? "Crie sua conta" : "Entre na sua conta"}</h1>
        {emailEnabled ? <>
          {(creating || challenge) && <p className="login-card-copy">{challenge ? "Use o aplicativo autenticador ou um código de recuperação." : "Cadastre seu e-mail e uma senha com pelo menos 12 caracteres."}</p>}
          <form onSubmit={submit} aria-busy={pending}>
            {challenge ? <FactorFields factor={factor} onChange={setFactor} /> : <>
            {creating && <><label className="login-label" htmlFor="login-name">Seu nome</label><input id="login-name" className="login-input" autoComplete="name" maxLength={80} value={name} onChange={e => setName(e.target.value)} required disabled={pending} /></>}
            <label className="login-label" htmlFor="login-email">Seu e-mail</label>
            <input id="login-email" className="login-input" type="email" autoComplete="email" inputMode="email" maxLength={254} placeholder="voce@exemplo.com" value={email} onChange={e => setEmail(e.target.value)} required disabled={pending} />
            <label className="login-label" htmlFor="login-password">Senha</label>
            <input id="login-password" className="login-input" type="password" autoComplete={creating ? 'new-password' : 'current-password'} minLength={creating ? 12 : 1} maxLength={128} value={password} onChange={e => setPassword(e.target.value)} required disabled={pending} />
            {creating && <><label className="login-label" htmlFor="login-confirmation">Confirme a senha</label><input id="login-confirmation" className="login-input" type="password" autoComplete="new-password" minLength={12} maxLength={128} value={confirmation} onChange={e => setConfirmation(e.target.value)} required disabled={pending} /></>}
            </>}
            <button className="button primary login-submit" type="submit" disabled={pending}>{pending ? "Aguarde…" : challenge ? "Confirmar código" : creating ? "Criar conta" : "Entrar"}<ArrowRight size={17} /></button>
          </form>
          <button className="button secondary login-provider-button" type="button" disabled={pending} onClick={() => { if (challenge) setChallenge(false); else setCreating(!creating); setMessage(''); setPassword(''); setConfirmation(''); }}>{challenge ? "Reiniciar login" : creating ? "Já tenho conta — entrar" : "Ainda não tenho conta — cadastrar"}</button>
          {emailFlows ? <div className="login-preview">
            <Link href="/login/conta/recuperar" className="text-link">Esqueci minha senha</Link>
            <Link href="/login/conta/verificar" className="button secondary login-provider-button">Verificar e-mail ou reenviar link</Link>
          </div> : creating && <p className="fine-print">Guarde sua senha em um gerenciador. A recuperação por e-mail ainda não está disponível.</p>}
        </> : <p className="login-card-copy">{microsoftEnabled ? 'Continue com sua conta Microsoft.' : 'O acesso por conta está em configuração. A demonstração continua disponível.'}</p>}
        {microsoftEnabled && <a className="button secondary login-provider-button" href="/.auth/login/aad?post_login_redirect_uri=%2F%3Fmode%3Daccount">Entrar com Microsoft</a>}
        {message && <p className="notice warning login-message" role="alert">{message}</p>}
        <div className="login-preview"><Link className="button secondary login-preview-button" href="/?mode=demo" prefetch={false}>Acessar demonstração</Link><small>Os exemplos são fictícios e ficam salvos somente neste navegador.</small></div>
      </div>
    </section>
  </main>;
}
