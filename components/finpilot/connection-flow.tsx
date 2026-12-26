"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, FileUp, Landmark, ShieldCheck, Unplug } from "lucide-react";
import type { BankCapabilities, PersonalChoices } from "@/lib/bank-capabilities";

export function PassportLink({ children }: { children: string }) {
  return <a className="text-link fp-passport" href="https://passport.pluggy.ai/" target="_blank" rel="noopener noreferrer">
    {children} <ArrowUpRight size={16} aria-hidden="true" />
  </a>;
}

type Props = {
  provider: BankCapabilities;
  options?: PersonalChoices;
  disconnect?: { institution: string | null };
  cancel: () => void;
  confirm: (slot?: number) => void;
  importFile: () => void;
};

export function ConnectionFlow({ provider, options, disconnect, cancel, confirm, importFile }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [selecting, setSelecting] = useState(false);
  const [slot, setSlot] = useState(options?.slots[0]);
  const personal = provider.method === "passport";
  const simulated = provider.method === "simulation";
  const canSelect = !!options?.slots.length && options.configured !== false;
  const unavailable = provider.method === "disabled" || (personal && !canSelect);
  const title = disconnect ? personal ? "Desvincular esta conta?" : "Revogar conexão?"
    : unavailable ? "Conexão indisponível"
    : selecting ? "Qual conexão deseja usar?"
    : personal ? "Conectar pelo Meu Pluggy" : simulated ? "Conectar conta de teste" : "Conectar pelo Sandbox";
  useEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => { heading.current?.focus(); }, [selecting]);

  return <dialog ref={ref} className="fp-prompt fp-connection-flow" aria-labelledby="fp-connect-title" onCancel={cancel}>
    <div className="fp-emblem">{disconnect ? <Unplug /> : <Landmark />}</div>
    {personal && !unavailable && !disconnect && <small>Etapa {selecting ? "2 de 2 · Confirmação" : "1 de 2 · Autorização"}</small>}
    <h2 ref={heading} tabIndex={-1} id="fp-connect-title">{title}</h2>
    {disconnect ? <>
      <p>O FinPilot apagará os dados bancários e as revisões de <strong>{disconnect.institution || "esta conexão"}</strong>. Seus lançamentos manuais e importados serão mantidos.</p>
      {personal && <p>Para interromper o compartilhamento no provedor, <PassportLink>revogue também no Meu Pluggy</PassportLink>.</p>}
    </> : unavailable ? <>
      <p>{personal && options?.configured ? "Todas as conexões disponíveis já estão vinculadas." : "A conexão bancária ainda não está disponível para esta conta."} Você pode importar um extrato ou registrar seus gastos manualmente.</p>
      <p>Após escolher o arquivo, revise os lançamentos e confirme quais deseja importar.</p>
    </> : <>
      {personal && !selecting && <>
        <p>Autorize suas próprias contas no Pluggy Passport (Meu Pluggy). Escolha o banco e siga as instruções da instituição.</p>
        <p><PassportLink>Abrir Meu Pluggy</PassportLink></p>
        <p>Ao voltar, escolha uma conexão disponível para consultar no FinPilot.</p>
      </>}
      {selecting && canSelect && <label>Conexão disponível
        <select value={slot} onChange={e => setSlot(Number(e.target.value))}>
          {options!.slots.map((number, index) => <option key={number} value={number}>
            {options!.labels?.[index] ?? "Conexão " + number}
          </option>)}
        </select>
      </label>}
      {simulated && <p>Use a <strong>Instituição de teste FinPilot</strong> para explorar o FinPilot com dados simulados. Nenhum banco real será acessado.</p>}
      {provider.method === "widget" && <p>Escolha uma instituição fictícia e autorize o acesso no ambiente de testes da Pluggy. Use apenas os dados de teste.</p>}
      <div className="fp-connect-scope"><strong><ShieldCheck size={18} /> Somente leitura</strong>
        <p>O FinPilot guarda saldos, movimentações, cartões e investimentos disponíveis. Não pede sua senha bancária nem movimenta dinheiro.</p>
        {personal && selecting && <p>A consulta ocorre agora e a cada 24 h com Contas aberta. Desvincule aqui e revogue o acesso no Meu Pluggy quando quiser.</p>}
        {!personal && <p>Você pode revogar a conexão em Contas.</p>}
      </div>
    </>}
    <div className="fp-bank-tools">
      <button className="button secondary" onClick={cancel}>Cancelar</button>
      {disconnect ? <button className="button primary" onClick={() => confirm()}>{personal ? "Confirmar desvinculação" : "Confirmar revogação"}</button>
        : unavailable ? <button className="button primary" onClick={importFile}><FileUp size={16} />Importar extrato</button>
        : personal && !selecting ? <button className="button primary" onClick={() => setSelecting(true)}>Já autorizei</button>
        : <button className="button primary" onClick={() => confirm(slot)}>
          {personal ? "Vincular e consultar" : simulated ? "Conectar instituição de teste" : "Abrir Pluggy Sandbox"}
        </button>}
    </div>
    {personal && !unavailable && !disconnect && (selecting
      ? <button className="text-link" onClick={() => setSelecting(false)}>Voltar</button>
      : <button className="text-link" onClick={importFile}>Importar extrato</button>)}
  </dialog>;
}
