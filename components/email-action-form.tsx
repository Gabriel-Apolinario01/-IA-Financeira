"use client";
import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';

const actions = {
  recuperar: ['Recuperar senha', 'request-password-reset', 'Solicitar link'],
  redefinir: ['Criar nova senha', 'reset-password', 'Salvar nova senha'],
  verificar: ['Verificação de e-mail', 'send-verification-email', 'Solicitar novo link'],
  confirmar: ['Confirmar endereço de e-mail', 'verify-email', 'Confirmar e-mail'],
} as const;
export type EmailAction = keyof typeof actions;

export default function EmailActionForm({ action }: { action: EmailAction }) {
  const [title, endpoint, label] = actions[action];
  const requestLink = action === 'recuperar' || action === 'verificar';
  const token = useRef('');
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState('');
  const [verified, setVerified] = useState<boolean | null>(null);
  useEffect(() => {
    if (location.hash) {
      token.current = new URLSearchParams(location.hash.slice(1)).get('token') ?? '';
      history.replaceState(history.state, '', location.pathname);
    }
    if (action !== 'verificar') return;
    const controller = new AbortController();
    void fetch('/api/auth/get-session', { cache: 'no-store', signal: controller.signal })
      .then(async response => {
        if (response.ok) setVerified((await response.json())?.user?.emailVerified ?? null);
        else if (response.status === 403) setVerified(false);
      }).catch(() => {});
    return () => controller.abort();
  }, [action]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    if (action === 'redefinir' && fields.get('password') !== fields.get('confirm')) {
      setMessage('As senhas não coincidem.'); return;
    }
    if (!requestLink && !token.current) { setMessage('Link inválido ou expirado. Solicite outro link.'); return; }
    setPending(true); setMessage('');
    try {
      const body = requestLink ? { email: fields.get('email') } :
        { token: token.current, ...(action === 'redefinir' && { newPassword: fields.get('password') }) };
      const response = await fetch('/api/auth/' + endpoint, { method: 'POST', cache: 'no-store',
        headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (!response.ok) {
        setMessage(response.status === 429 ? 'Muitas solicitações. Aguarde antes de tentar novamente.' :
          response.status >= 500 || response.status === 404 ? 'Serviço indisponível. Tente mais tarde.' :
          requestLink ? 'Confira o endereço e tente novamente.' : 'Link inválido ou expirado. Solicite outro link.');
        return;
      }
      if (!requestLink) { token.current = ''; form.reset(); setDone(true); }
      setMessage(requestLink ? 'Solicitação recebida. Se a conta puder receber o link, confira seu e-mail e a pasta de spam.' :
        action === 'redefinir' ? 'Senha alterada. Volte ao login e entre com a nova senha.' : 'E-mail verificado. Você já pode voltar ao login.');
    } catch { setMessage('Falha de conexão. Tente novamente.'); }
    finally { setPending(false); }
  }

  return <><h1>{title}</h1>
    {verified !== null && <p>{verified ? 'Seu endereço já está verificado.' : 'Seu endereço ainda não foi verificado.'}</p>}
    {!done && verified !== true && <form onSubmit={submit} aria-busy={pending}>
      {requestLink && <label className="login-label">Seu e-mail<input className="login-input" type="email" name="email" autoComplete="email" maxLength={254} required /></label>}
      {action === 'redefinir' && <>{[['password', 'Nova senha (12 a 128 caracteres)'], ['confirm', 'Confirme a nova senha']].map(([name, text]) =>
        <label key={name} className="login-label">{text}<input className="login-input" type="password" name={name} autoComplete="new-password" minLength={12} maxLength={128} required /></label>)}</>}
      <button className="button primary login-submit" disabled={pending}>{pending ? 'Aguarde…' : label}</button>
    </form>}
    {message && <p role="status" className="login-message">{message}</p>}
    {!requestLink && !done && <p><Link href={'/login/conta/' + (action === 'redefinir' ? 'recuperar' : 'verificar')}>Solicitar outro link</Link></p>}
  </>;
}
