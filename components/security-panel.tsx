'use client';
import Link from 'next/link';
import { ArrowLeft, Monitor, ShieldCheck } from 'lucide-react';
import { ACCOUNT_REFRESH_CHANNEL, notifyAccountChanged, sentByThisPage } from '@/lib/account-session';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import qr from 'qrcode-generator';
import { FactorFields } from './factor-fields';
import { Brand } from './finpilot/ui';

type Session = { id: string; browser: string; current: boolean; createdAt: string; updatedAt: string };
type Settings = { enabled: boolean; sessions: Session[] };
type Action = 'enable' | 'confirm' | 'disable' | 'regenerate' | 'revoke' | 'revoke-others';

async function settings(): Promise<Settings> {
  const response = await fetch('/api/security', { cache: 'no-store' });
  if (!response.ok) throw new Error(response.status === 401 ? 'Entre na sua conta para continuar.' : 'Não foi possível consultar sua conta.');
  return response.json();
}

export default function SecurityPanel() {
  const [data, setData] = useState<Settings | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [action, setAction] = useState<Action | null>(null);
  const [target, setTarget] = useState('');
  const [factor, setFactor] = useState('totp');
  const [setup, setSetup] = useState<{ image: string; key: string } | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const invalidated = useRef(false);
  useEffect(() => {
    let mounted = true;
    void settings().then(value => { if (mounted) setData(value); }).catch(error => { if (mounted) setMessage(error.message); });
    const clear = () => { setCodes([]); setSetup(null); setAction(null); };
    const invalidate = () => {
      mounted = false;
      invalidated.current = true;
      clear();
      setData(null);
      window.location.reload();
    };
    const restored = (event: PageTransitionEvent) => { if (event.persisted) invalidate(); };
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(ACCOUNT_REFRESH_CHANNEL) : null;
    channel?.addEventListener('message', event => { if (!sentByThisPage(event)) invalidate(); });
    window.addEventListener('pagehide', clear);
    window.addEventListener('pageshow', restored);
    return () => {
      mounted = false;
      channel?.close();
      window.removeEventListener('pagehide', clear);
      window.removeEventListener('pageshow', restored);
    };
  }, []);
  function select(next: Action | null, id = '') {
    setAction(next); setTarget(id); setFactor('totp'); setSetup(null); setCodes([]); setMessage('');
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !action) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    setPending(true); setMessage('');
    try {
      const response = await fetch('/api/security', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, sessionId: target, factor, password: fields.get('password'), code: fields.get('code') }) });
      const reply = await response.json();
      if (invalidated.current) return;
      if (!response.ok) throw new Error(reply.error || 'Não foi possível concluir.');
      form.reset();
      if (action === 'enable') {
        const matrix = qr(0, 'M');
        matrix.addData(reply.uri); matrix.make();
        setSetup({ key: new URL(reply.uri).searchParams.get('secret')!, image: matrix.createDataURL(4) });
        setAction('confirm'); return;
      }
      setSetup(null); setAction(null); setCodes(reply.backupCodes ?? []);
      setMessage('Alteração concluída.');
      if (action === 'revoke' && data?.sessions.some(s => s.id === target && s.current)) {
        notifyAccountChanged();
        window.location.replace('/login'); return;
      }
      const current = await settings();
      if (!invalidated.current) setData(current);
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Falha de conexão.'); }
    finally { setPending(false); }
  }
  const buttonsLocked = pending || action !== null;
  return <main className="fp-public fp-security">
    <div className="fp-security-wrap">
      <header>
        <Brand small />
        <Link className="text-link" href="/?mode=account"><ArrowLeft size={16} />Voltar à conta</Link>
      </header>
      <h1>Segurança da conta</h1>
      {!data && <p role="status">{message ? <Link href="/login">Ir para o login</Link> : 'Carregando…'}</p>}
      {message && <p role="status">{message}</p>}
      {data && <>
        <section className="fp-security-panel">
        <div className="fp-security-title">
          <h2><ShieldCheck size={22} />Autenticação em dois fatores</h2>
          <p data-enabled={data.enabled}>{data.enabled ? 'Ativada' : 'Desativada'}</p>
        </div>
        <p>Use um aplicativo autenticador para confirmar o acesso além da senha.</p>
        {data.enabled ? <div className="settings-actions">
          <button disabled={buttonsLocked} className="button secondary" onClick={() => select('regenerate')}>Gerar novos códigos</button>
          <button disabled={buttonsLocked} className="button secondary fp-caution" onClick={() => select('disable')}>Desativar segundo fator</button></div>
          : <button disabled={buttonsLocked} className="button primary" onClick={() => select('enable')}>Configurar autenticador</button>}
        </section>
        {action && <form className="fp-security-panel" key={action} onSubmit={submit} aria-busy={pending}>
          <h3>{({ enable: 'Confirme sua senha para iniciar', confirm: 'Configure o aplicativo em até cinco minutos',
            disable: 'Desativar o segundo fator e encerrar as outras sessões?', regenerate: 'Substituir todos os códigos anteriores?',
            revoke: 'Encerrar a sessão selecionada?', 'revoke-others': 'Encerrar todas as outras sessões?' })[action]}</h3>
          {setup && <>{/* eslint-disable-next-line @next/next/no-img-element -- Inline QR generated on device; never submit its data to an image optimizer. */}
            <img src={setup.image} alt="QR para o aplicativo autenticador" width={200} height={200} />
            <p>Chave manual <code>{setup.key}</code></p></>}
          {['enable','disable','regenerate'].includes(action) && <label className="login-label">Senha atual
            <input className="login-input" type="password" autoComplete="current-password" name="password" maxLength={128} required /></label>}
          {action === 'confirm' ? <label className="login-label">Código do autenticador
            <input className="login-input" name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required /></label>
            : (action === 'disable' || action === 'regenerate') && <FactorFields factor={factor} onChange={setFactor} />}
          <div className="settings-actions"><button className="button primary" disabled={pending}>Confirmar</button>
            <button type="button" className="button secondary" disabled={pending} onClick={() => select(null)}>Cancelar</button></div>
        </form>}
        {codes.length > 0 && <section className="fp-security-panel"><h3>Guarde seus códigos de recuperação</h3>
          <p>Cada código funciona uma vez. Guarde-os antes de fechar esta página.</p><pre>{codes.join('\n')}</pre>
          <button className="button secondary" onClick={async () => {
            try { await navigator.clipboard.writeText(codes.join('\n')); setMessage('Códigos copiados.'); }
            catch { setMessage('Selecione os códigos e copie manualmente.'); }
          }}>Copiar códigos</button> <button className="button secondary" onClick={() => setCodes([])}>Já guardei</button></section>}
        <section className="fp-security-panel">
        <h2><Monitor size={22} />Sessões ativas</h2>
        {data.sessions.length === 0 && <p>Nenhuma sessão listada.</p>}
        {data.sessions.map(item => <section className="fp-session" key={item.id}><div><strong>{item.browser}{item.current && ' · Sessão atual'}</strong>
          <p>Criada em {new Date(item.createdAt).toLocaleString('pt-BR')}<br/>Atualizada em {new Date(item.updatedAt).toLocaleString('pt-BR')}</p>
          </div><button className="button secondary fp-caution" disabled={buttonsLocked} onClick={() => select('revoke', item.id)}>Encerrar sessão</button></section>)}
        {data.sessions.length > 1 && <button className="button secondary fp-caution" disabled={buttonsLocked} onClick={() => select('revoke-others')}>Encerrar outras sessões</button>}
        </section>
      </>}
    </div></main>;
}
