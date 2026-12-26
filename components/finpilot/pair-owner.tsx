"use client";

import { type FormEvent, useState } from "react";

export function PairOwner({ generation }: { generation: string }) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [linked, setLinked] = useState(false);
  const [closed, setClosed] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || closed || linked) return;
    const input = event.currentTarget.querySelector("input")!;
    const code = input.value;
    input.value = "";
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/banking/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ generation, code }),
        cache: "no-store",
        redirect: "error",
      });
      const data = await response.json();
      if (response.ok && data.linked === true) setLinked(true);
      else {
        setClosed([404, 410, 429, 503].includes(response.status));
        setError(data.error || "Confira o resultado no terminal.");
      }
    } catch {
      setClosed(true);
      setError("A comunicação foi interrompida. Confira o resultado no terminal.");
    } finally {
      setPending(false);
    }
  }

  if (linked) return <div role="status">
    <p className="login-message">Conta local vinculada com sucesso.</p>
    <p>Feche esta aba. Quando o assistente encerrar, inicie o FinPilot no terminal com <code>node scripts/finpilot-local.mjs --profile personal</code>.</p>
  </div>;

  return <>
    {!closed && <form method="post" onSubmit={submit} aria-busy={pending} autoComplete="off">
      <p className="login-card-copy">Esta instalação ficará vinculada apenas à conta escolhida no terminal. O vínculo é permanente.</p>
      <label className="login-label" htmlFor="pair-code">Código do terminal</label>
      <input className="login-input" id="pair-code" type="password" autoComplete="off" autoCapitalize="none"
        spellCheck={false} minLength={16} maxLength={16} required disabled={pending} aria-describedby="pair-help" />
      <p className="fine-print" id="pair-help">Digite os 16 caracteres do terminal. Não compartilhe esse código.</p>
      <button className="button primary login-submit" type="submit" disabled={pending}>
        {pending ? "Vinculando…" : "Confirmar vínculo"}
      </button>
    </form>}
    {error && <p role="alert" className="login-message">{error}</p>}
  </>;
}
