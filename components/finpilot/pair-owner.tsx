"use client";

import { useEffect, useState } from "react";

export function PairOwner({ generation }: { generation: string }) {
  const [result, setResult] = useState<{ code: string; expiresAt: string; generation: string }>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!result) return;
    const expiry = setTimeout(() => {
      setResult(undefined);
      setError("Código expirado. Entre novamente para mostrar um novo código.");
    }, Math.max(0, Date.parse(result.expiresAt) - Date.now()));
    return () => clearTimeout(expiry);
  }, [result]);

  async function generate() {
    setPending(true);
    setError("");
    setResult(undefined);
    try {
      const response = await fetch("/api/banking/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ generation }),
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Não foi possível gerar o código.");
        return;
      }
      setResult({ ...data, generation });
    } catch {
      setError("Não foi possível gerar o código. Tente novamente.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="card fp-bank-intro">
      <h3>Vincular conta local</h3>
      <p>Use um código de uma sessão recente para vincular esta conta ao perfil pessoal.</p>
      <button className="button primary" type="button" onClick={() => void generate()} disabled={pending}>
        {pending ? "Gerando código…" : "Mostrar código de vinculação"}
      </button>
      <div aria-live="polite">
        {error && <p>{error}</p>}
        {result?.generation === generation && (
          <>
            <p>
              Código <code>{result.code}</code>. Válido até{" "}
              <time dateTime={result.expiresAt}>{new Date(result.expiresAt).toLocaleTimeString("pt-BR")}</time>.
            </p>
            <p>Pare o FinPilot com Ctrl+C e execute <code>node scripts/finpilot-local.mjs --profile personal --bind-owner</code> no terminal.</p>
          </>
        )}
      </div>
    </section>
  );
}
