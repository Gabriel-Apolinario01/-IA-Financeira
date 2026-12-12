'use client';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import qr from 'qrcode-generator';
import { FactorFields } from './factor-fields';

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
  useEffect(() => {
    let mounted = true;
    void settings().then(value => { if (mounted) setData(value); }).catch(error => { if (mounted) setMessage(error.message); });
    const clear = () => { setCodes([]); setSetup(null); setAction(null); };
    window.addEventListener('pagehide', clear);
    return () => { mounted = false; window.removeEventListener('pagehide', clear); };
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
        window.location.replace('/login'); return;
      }
      setData(await settings());
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Falha de conexão.'); }
    finally { setPending(false); }
  }
  const buttonsLocked = pending || action !== null;
  return <main className="login-page" style={{ padding: 'clamp(1rem, 4vw, 3rem)' }}>
    <section className="login-card" style={{ maxWidth: '40rem', margin: 'auto', overflowWrap: 'anywhere' }}>
      <Link className="text-link" href="/?mode=account">Voltar à conta</Link><h1>Segurança da conta</h1>
      {!data && <p>{message ? <Link href="/login">Ir para o login</Link> : 'Carregando…'}</p>}
      {data && <>
        <h2>Autenticação em dois fatores</h2><p>{data.enabled ? 'Ativada' : 'Desativada'}</p>
        {data.enabled ? <div className="settings-actions">
          <button disabled={buttonsLocked} className="button secondary" onClick={() => select('regenerate')}>Gerar novos códigos</button>
          <button disabled={buttonsLocked} className="button secondary" onClick={() => select('disable')}>Desativar segundo fator</button></div>
          : <button disabled={buttonsLocked} className="button secondary" onClick={() => select('enable')}>Configurar autenticador</button>}
        {action && <form key={action} onSubmit={submit} aria-busy={pending}>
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
        {codes.length > 0 && <section><h3>Guarde seus códigos de recuperação</h3>
          <p>Cada código funciona uma vez. Guarde-os antes de fechar esta página.</p><pre>{codes.join('\n')}</pre>
          <button className="button secondary" onClick={async () => {
            try { await navigator.clipboard.writeText(codes.join('\n')); setMessage('Códigos copiados.'); }
            catch { setMessage('Selecione os códigos e copie manualmente.'); }
          }}>Copiar códigos</button> <button className="button secondary" onClick={() => setCodes([])}>Já guardei</button></section>}
        <h2>Sessões ativas</h2>
        {data.sessions.map(item => <section key={item.id}><strong>{item.browser}{item.current && ' · Sessão atual'}</strong>
          <p>Criada em {new Date(item.createdAt).toLocaleString('pt-BR')}<br/>Atualizada em {new Date(item.updatedAt).toLocaleString('pt-BR')}</p>
          <button className="button secondary" disabled={buttonsLocked} onClick={() => select('revoke', item.id)}>Encerrar sessão</button></section>)}
        {data.sessions.length > 1 && <button className="button secondary" disabled={buttonsLocked} onClick={() => select('revoke-others')}>Encerrar outras sessões</button>}
      </>}
      {message && <p role="status">{message}</p>}
    </section></main>;
}
