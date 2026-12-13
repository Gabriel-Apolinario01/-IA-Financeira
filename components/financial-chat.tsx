"use client";
import { ArrowUp, LockKeyhole, MessageSquarePlus, Sparkles } from "lucide-react";
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { ChatAnswer } from '../lib/financial-chat';

type Exchange = { question: string; answer: ChatAnswer };
export function FinancialChat({ month, account, generation, allowMessages, allowMetrics }: {
  month: string; account: boolean; generation: string; allowMessages: boolean; allowMetrics: boolean;
}) {
  const [turns,setTurns] = useState<Exchange[]>([]);
  const [question,setQuestion] = useState('');
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const [metrics,setMetrics] = useState(false);
  const [pending,setPending] = useState(false);
  const [error,setError] = useState('');
  const [expired, setExpired] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (log.current && (turns.length || pending)) {
      const last = log.current.lastElementChild;
      log.current.scrollTop = last instanceof HTMLElement ? last.offsetTop : 0;
    }
  }, [turns, pending]);
  function reset() {
    active.current?.abort(); active.current = null;
    input.current?.focus(); setPending(false); setTurns([]); setQuestion(''); setError('');
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    const text = question.trim().replace(/[\r\n]+/g, " ");
    if (active.current || !text || text.length > 600 || turns.length >= 20) return;
    const controller = new AbortController();
    active.current = controller; setPending(true); setError('');
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20_000)]);
    function expire() {
      if (active.current !== controller) return;
      setTurns([]); setQuestion(''); setMetrics(false); setExpired(true);
    }
    // A different tab can replace the cookie while this view is mounted.
    // Check before sending context and before accepting the reply.
    async function sameWorkspace() {
      const res = await fetch('/api/account', { cache: 'no-store', redirect: 'error', signal });
      if ([401, 403, 409].includes(res.status)) { expire(); return false; }
      if (!res.ok) throw Error('Sessão indisponível.');
      const current = await res.json();
      if (!generation || current.closing || current.generation !== generation) { expire(); return false; }
      return active.current === controller;
    }
    try {
      if (!(await sameWorkspace())) return;
      const response = await fetch('/api/chat', {method:'POST',headers:{'Content-Type':'application/json','x-las-generation':generation},
        body:JSON.stringify({month,question:text,history:turns.slice(-5).map(t=>t.question),
          previousAnswers:turns.slice(-5).map(t=>t.answer.paragraphs.join(' ').slice(0,600)),shareMessages:false,shareMetrics:metrics}),
        signal});
      if ([401, 403, 409].includes(response.status)) { expire(); return; }
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.paragraphs) || !Array.isArray(data.facts) || !Array.isArray(data.sources)) {
        throw Error('Resposta indisponível.');
      }
      if (!(await sameWorkspace())) return;
      setTurns(old=>[...old,{question:text,answer:data}]); setQuestion('');
    } catch (e) {
      if (active.current === controller) setError(e instanceof Error && e.name === 'TimeoutError'
        ? 'A resposta demorou. Tente enviar novamente.' : 'Não foi possível responder. Confira sua conexão e tente novamente.');
    } finally {
      if (active.current === controller) { active.current=null; setPending(false); input.current?.focus(); }
    }
  }
  const limit = turns.length >= 20;
  return <section className="financial-chat fp-dialogue" data-tour="financial-chat" data-tour-busy={pending}>
    {expired ? <div className="fp-welcome">
      <h2 role="alert">Sua sessão mudou</h2>
      <p>Por privacidade, a conversa foi limpa. Recarregue para verificar a conta atual.</p>
      <button className="button primary" onClick={() => window.location.reload()}>Recarregar</button>
    </div> : !account ? <div className="fp-welcome">
      <span className="fp-emblem"><LockKeyhole size={22} /></span>
      <h2>Converse no seu espaço pessoal</h2>
      <p>Entre para tirar dúvidas com o assistente local. Na demonstração, os guias e simuladores ficam em Aprender.</p>
      <Link prefetch={false} className="button primary" href="/login">Entrar na conta</Link>
    </div> : <>
      <header>
        <details>
          <summary>Resposta local · {metrics ? "Com resumo" : "Sem resumo"}</summary>
          <p>As últimas cinco perguntas e respostas dão contexto à conversa. Ao trocar o mês, mudar uma permissão ou recarregar, o histórico é limpo.</p>
          <p>O resumo inclui categorias, renda, metas, dívidas e pendências do orçamento. O chat não consulta as contas de teste nem movimenta dinheiro.</p>
          <p>Sem memória persistente ou envio externo nesta versão.
            {(allowMessages || allowMetrics) && " Suas preferências da Central de privacidade não ativam envio nesta conversa."}</p>
        </details>
        <button className="button secondary" onClick={() => { reset(); setMetrics(false); }}><MessageSquarePlus size={16} />Nova conversa</button>
      </header>
      {!turns.length && !pending && <div className="fp-welcome">
        <span className="fp-emblem"><Sparkles size={25} /></span>
        <h2>O que você quer entender?</h2>
        <p>Escolha uma pergunta ou escreva a sua.</p>
        <div>{["Como organizar minha renda?", "Como planejar minha reserva?", "Como reduzir gastos com lazer?"].map(text =>
          <button key={text} className="button secondary" onClick={() => { setQuestion(text); input.current?.focus(); }}>{text}</button>)}</div>
      </div>}
      <div role="log" ref={log} aria-label="Histórico da conversa" aria-live="polite" tabIndex={turns.length ? 0 : -1}>
        {turns.map(({ question: prompt, answer }, i) => <article className="chat-turn" key={i}>
          <h3>{prompt}</h3>
          <small><Sparkles size={15} />{answer.mode === 'groq' ? 'IA · Groq' : 'Orientação local'}</small>
          {answer.notice && <p>{answer.notice}</p>}
          {answer.paragraphs.map((p,j) => <p key={j}>{p}</p>)}
          {!!answer.facts.length && <ul>{answer.facts.map(v => <li key={v}>{v}</li>)}</ul>}
          {answer.facts.length > 0 && metrics && <small>Somente registros do orçamento. Um total zerado pode indicar falta de lançamentos.</small>}
          {answer.sources.map(source => <a className="source-link" key={source.url} href={source.url}
            rel="noopener noreferrer" target="_blank">{source.title}</a>)}
        </article>)}
        {pending && <div className="fp-thinking"><strong>{question}</strong><p role="status">Preparando a resposta…</p></div>}
      </div>
      <div className="fp-compose">
        {error && <p role="alert">{error}</p>}
        {limit && <p role="status">Você chegou a 20 perguntas. Inicie uma nova conversa para continuar.</p>}
        <label className="checkbox"><input type="checkbox" checked={metrics} disabled={pending}
          onChange={e => { reset(); setMetrics(e.target.checked); }} />Usar os totais do mês
          {!!turns.length && " (limpa a conversa)"}</label>
        <form onSubmit={submit}>
          <textarea id="chat-question" data-tour="chat-question" rows={2} ref={input} aria-label="Sua pergunta"
            placeholder="Escreva sua dúvida…" maxLength={600} value={question}
            onChange={e => setQuestion(e.target.value)} readOnly={pending || limit}
            onKeyDown={e => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }} />
          <button className="button primary" aria-label="Enviar pergunta" title="Enviar pergunta"
            disabled={pending || !question.trim() || limit}><ArrowUp size={21} /></button>
        </form>
        <small>Evite incluir informações pessoais. <span>{question.length}/600</span></small>
      </div>
    </>}
  </section>;
}
