"use client";

import { useEffect, useState, type FormEvent } from 'react';
import { FactorFields } from './factor-fields';
import type { ConsentPurpose, Profile } from '../lib/types';

type Account = { closing?: 'clear' | 'delete-account'; name: string; email: string; generation: string; local: boolean; mfa: boolean; canManage: boolean };
type Action = 'export' | 'clear' | 'delete-account';

export function PrivacyPanel({ profile, provider, pending, save }: {
  profile: Profile; provider: string; pending: boolean; save: (key: ConsentPurpose, enabled: boolean) => Promise<unknown>;
}) {
  const [info, setInfo] = useState<Account>();
  const [action, setAction] = useState<Action>('export');
  const [format, setFormat] = useState('json');
  const [phrase, setPhrase] = useState('');
  const [factor, setFactor] = useState('totp');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const required = action === 'clear' ? 'EXCLUIR DADOS' : 'EXCLUIR CONTA';
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const response = await fetch('/api/account', { cache: 'no-store', signal: controller.signal });
      if (!response.ok) throw Error();
      const data: Account = await response.json();
      setInfo(data);
      if (data.closing) { setAction(data.closing); setNotice("Exclusão pendente. Confirme novamente para retomar."); }
    }
    void load().catch(() => { if (!controller.signal.aborted) setNotice('Não foi possível consultar o cadastro. Reabra as configurações.'); });
    return () => controller.abort();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!info || !info.canManage || busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true); setNotice('');
    try {
      const response = await fetch('/api/account', { method: action === 'export' ? 'POST' : 'DELETE',
        headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, format, generation: info.generation,
          confirmation: phrase, password: fields.get('password'), code: fields.get('code'), factor }) });
      if (!response.ok) throw Error((await response.json()).error);
      if (action === 'export') {
        const url = URL.createObjectURL(await response.blob());
        const link = document.createElement('a');
        link.href = url;
        link.download = format === 'csv' ? 'finpilot-transacoes.csv' : 'finpilot-dados.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setNotice('Arquivo preparado para download.');
        form.reset();
      } else {
        if ('BroadcastChannel' in window) {
          const channel = new BroadcastChannel('las-privacy');
          channel.postMessage('refresh');
          channel.close();
        }
        if (action === 'clear') window.location.reload();
        else window.location.replace('/login');
      }
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Não foi possível concluir a operação.'); }
    finally { setBusy(false); }
  }

  const choices: [ConsentPurpose, string][] = [
    [provider === 'Groq' ? 'groqConsent' : 'aiConsent', 'Enviar métricas agregadas à ' + provider + ' para explicar o orçamento.'],
    ['chatMessages', 'Permitir perguntas educativas predefinidas à Groq quando a conta tiver somente dados manuais.'],
    ['chatMetrics', 'Permitir que o chat envie à Groq resumos de receitas, gastos, metas e dívidas quando eu selecionar essa opção na conversa.'],
  ];
  const inactive = provider === 'Groq' ? 'aiConsent' : 'groqConsent';
  if (profile[inactive]) choices.push([inactive, 'Manter a autorização anterior de diagnóstico para ' + (provider === 'Groq' ? 'OpenAI.' : 'Groq.')]);
  return <>
    <section className="card" id="fp-privacy"><h2>Central de privacidade</h2>
      {info && <p><strong>{info.name}</strong><br />{info.email}</p>}
      <p>Seu cadastro controla o acesso ao perfil e aos registros financeiros. Você pode usar as funções locais com todas as permissões desligadas.</p>
      <h3>Compartilhamento opcional</h3>
      <p className="fine-print">O Assistente desta versão responde localmente, mesmo com as permissões de chat salvas.</p>
      {choices.map(([key, label]) => <label key={key} className="checkbox"><input type="checkbox" checked={Boolean(profile[key])}
        disabled={pending || busy} onChange={event => void save(key, event.target.checked)} /><span>{label}</span></label>)}
      <p className="fine-print">Totais de contas com lançamentos importados são usados apenas na análise local. O FinPilot processa extratos, descrições importadas, resumos bancários e trilhas bancárias localmente. Revogar uma escolha bloqueia novos pedidos dessa finalidade. Um pedido em andamento pode terminar e o provedor pode conservar informações já recebidas.</p>
    </section>
    <section className="card" id="fp-data" data-danger={action !== 'export'}><h2>Exportação e exclusão</h2>
      <p>Você pode guardar uma cópia antes de excluir. Os arquivos são baixados neste navegador.</p>
      <details><summary>O que está incluído na cópia?</summary><p>O JSON inclui cadastro, preferências, finanças, importações, informações bancárias disponíveis, permissões, memória educacional e datas das sessões locais. O CSV contém apenas os lançamentos do orçamento em centavos.</p></details>
      <p className="fine-print">Credenciais, segredos do autenticador e códigos de recuperação ficam fora da exportação. A exclusão atua no banco ativo. Backups, logs, downloads e dados em provedores têm ciclos separados.</p>
      {info && !info.local && <p>A identidade externa é administrada pelo provedor. Exportar ou limpar finanças exige uma confirmação recente de MFA informada pela plataforma. A exclusão da identidade externa está indisponível no FinPilot.</p>}
      {info?.canManage && <form onSubmit={submit}>
        <label className="login-label">Operação<select className="login-input" value={action} disabled={busy || Boolean(info.closing)} onChange={event => {
          setAction(event.target.value as Action); setPhrase(''); setNotice('');
        }}><option value="export">Exportar meus dados</option><option value="clear">Excluir dados financeiros</option>
          {info.local && <option value="delete-account">Excluir minha conta</option>}</select></label>
        {action === 'export' ? <label className="login-label">Formato<select className="login-input" value={format} onChange={e => setFormat(e.target.value)}>
          <option value="json">Dados completos em JSON</option><option value="csv">Lançamentos do orçamento em CSV</option></select></label> :
          <p role="alert">{action === 'clear' ? 'Seu cadastro e acesso serão mantidos. Perfil financeiro, históricos, escolhas de compartilhamento e registros serão apagados.' :
            'Seu cadastro, credenciais, sessões, preferências e registros financeiros serão excluídos.'} Esta operação é irreversível. Se você usa o Meu Pluggy, revogue também o acesso no Passport. As credenciais locais do provedor e o vínculo da instalação ficam fora do banco.</p>}
        {info.local && <label className="login-label">Senha atual<input key={action} className="login-input" type="password" name="password" autoComplete="current-password" required /></label>}
        {info.mfa && <FactorFields factor={factor} onChange={setFactor} />}
        {action !== 'export' && <label className="login-label">Digite {required} para confirmar<input className="login-input" value={phrase} onChange={e => setPhrase(e.target.value)} autoComplete="off" required /></label>}
        <button className={action === 'export' ? 'button secondary' : 'button danger'} disabled={busy || (action !== 'export' && phrase !== required)}>
          {action === 'export' ? 'Baixar arquivo' : action === 'clear' ? 'Excluir dados financeiros' : 'Excluir minha conta'}</button>
      </form>}
      <p role="status">{busy ? 'Processando…' : notice}</p>
    </section>
  </>;
}
