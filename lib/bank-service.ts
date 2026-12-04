import { createHash } from "node:crypto";
import { readBoundedJson } from "./bounded-response";
import { RepositoryError } from "./repository";

export function bankingConfigured() {
  return Boolean(process.env.LAS_BANK_SERVICE_URL);
}

export async function bankService(ownerId: string, path: string, method = "GET", payload?: unknown) {
  const base = process.env.LAS_BANK_SERVICE_URL;
  const secret = process.env.LAS_BANK_SERVICE_SECRET;
  if (!base || !secret || secret.length < 32) throw new RepositoryError(503, "O Sandbox bancário ainda não foi configurado.");
  const url = new URL(path, base);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) {
    throw new RepositoryError(503, "Revise a configuração do serviço bancário.");
  }
  const signal = AbortSignal.timeout(45000);
  const response = await fetch(url, { method, signal, redirect: "error", cache: "no-store",
    headers: { Authorization: "Bearer " + secret, "X-LAS-Owner": createHash("sha256").update(ownerId).digest("hex"),
      "Content-Type": "application/json" }, body: payload === undefined ? undefined : JSON.stringify(payload) });
  return readBoundedJson(response, signal, 8 * 1024 * 1024);
}
