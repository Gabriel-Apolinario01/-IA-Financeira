"use client";

import { useCallback, useEffect, useReducer, useState } from "react";
import { z } from "zod";
import { CATEGORIES } from "@/lib/types";
import { isValidDate, safeSum } from "@/lib/finance";

type Account = { key: string; name: string; institution: string; balance: number; updated: string };
const review = z.object({
  kind: z.enum(["match", "individual", "transfer", "invoice"]),
  localId: z.string().optional(), category: z.string().optional(),
});
export type BankReview = z.infer<typeof review>;
export type Movement = {
  version?: string; review?: BankReview; originalCategory?: string | null;
  key: string; accountKey: string; account: string; institution: string;
  date: string; description: string; amount: number; category: string | null;
};

export type BankView = {
  label?: string;
  generation?: string;
  status: "idle" | "loading" | "ready" | "unavailable" | "error";
  accounts: Account[];
  transactions: Movement[];
  balance: number | null;
  partial: boolean;
  retry: () => void;
};

type Snapshot = Omit<BankView, "retry"> & { expiresAt: number | null };

function empty(status: BankView["status"]): Snapshot {
  return { status, accounts: [], transactions: [], balance: null, partial: false, expiresAt: null };
}

// The provider gives signed, decimal strings. Never round sub-cent values or multiply floats.
const cents = z.string().regex(/^-?\d+(?:\.\d{1,2}0*)?$/).transform(value => {
  const [whole, fraction = ""] = value.split(".");
  const signed = Number(whole + fraction.slice(0, 2).padEnd(2, "0"));
  return signed === 0 ? 0 : signed;
}).refine(Number.isSafeInteger);

const instant = z.iso.datetime({ offset: true });
const connection = z.object({
  version: z.string().regex(/^[0-9a-f]{64}$/).optional(), reviews: z.record(z.uuid(), review).optional(),
  reference: z.uuid(), status: z.string().optional(), revocationPending: z.boolean(), institution: z.string().nullable(),
  refreshBy: instant.optional(), updated: instant.nullable(), expires: instant.nullable(),
  accounts: z.array(z.object({
    id: z.uuid(), name: z.string(), type: z.string(), currencyCode: z.string(), balance: cents,
  })),
  transactions: z.array(z.object({
    id: z.uuid(), accountId: z.uuid(), currencyCode: z.string(), status: z.string(),
    description: z.string(), category: z.string().nullable(), amount: cents,
    date: instant.transform(value => value.slice(0, 10)).refine(isValidDate),
  })),
});

const envelope = z.object({
  enabled: z.boolean(), profile: z.string().optional(), generation: z.string().optional(), connections: z.array(z.unknown()),
});

/** Only the same BANK / BRL / POSTED subset as banking/insights.py. No budget classification. */
export function readBankSnapshot(payload: unknown, generation: string, now = Date.now(), expected = "synthetic"): Snapshot {
  const result = envelope.safeParse(payload);
  if (!result.success) return empty("error");
  if (!result.data.enabled || !["synthetic", "personal", "sandbox"].includes(expected) || result.data.profile !== expected) return empty("unavailable");

  // A different login or workspace reset in another tab invalidates this view.
  if (!generation || result.data.generation !== generation) return empty("error");

  const snapshot = empty("ready");
  const monthly = new Map<string, number>();
  const accountIds = new Set<string>();
  const movements = new Set<string>();
  for (const raw of result.data.connections) {
    const parsed = connection.safeParse(raw);
    if (!parsed.success) return empty("error");
    const item = parsed.data;
    const deadlines = [item.expires, item.refreshBy].flatMap(date => date ? [Date.parse(date)] : []);
    const expiry = deadlines.length ? Math.min(...deadlines) : null;
    if ((item.status && item.status !== "ready") || item.revocationPending || !item.updated || !item.institution || (expiry !== null && expiry <= now)) {
      snapshot.partial = true;
      continue;
    }
    if (expiry !== null) snapshot.expiresAt = Math.min(snapshot.expiresAt ?? expiry, expiry);
    const eligible = new Map<string, Account>();
    for (const row of item.accounts) {
      if (row.type !== "BANK" || row.currencyCode !== "BRL") continue;
      // A duplicated account would make the total ambiguous across connections.
      if (accountIds.has(row.id)) return empty("error");
      accountIds.add(row.id);
      const account = {
        key: item.reference + ":" + row.id, institution: item.institution, name: row.name,
        balance: row.balance, updated: item.updated,
      };
      eligible.set(row.id, account);
      snapshot.accounts.push(account);
    }
    for (const row of item.transactions) {
      const account = eligible.get(row.accountId);
      if (!account || row.status !== "POSTED" || row.currencyCode !== "BRL") continue;
      const key = item.reference + ":" + row.id;
      if (movements.has(key)) return empty("error");
      movements.add(key);
      // Check each direction independently so offsetting large numbers cannot mask overflow.
      const bucket = row.date.slice(0, 7) + (row.amount < 0 ? "-" : "+");
      const total = (monthly.get(bucket) ?? 0) + Math.abs(row.amount);
      if (!Number.isSafeInteger(total)) return empty("error");
      monthly.set(bucket, total);
      const decision = item.reviews?.[row.id];
      const chosen = decision?.kind === "individual" ? CATEGORIES.find(c => c.id === decision.category)?.label : null;
      snapshot.transactions.push({
        key, version: item.version, review: decision, accountKey: account.key, account: account.name, institution: account.institution,
        amount: row.amount, date: row.date, category: chosen ?? row.category, originalCategory: row.category, description: row.description,
      });
    }
  }
  if (snapshot.accounts.length && !snapshot.partial) {
    try { snapshot.balance = safeSum(snapshot.accounts.map(account => account.balance)); }
    catch { return empty("error"); }
  }
  return snapshot;
}

export function useBankView(generation: string, profile = "synthetic"): BankView {
  const [loaded, setLoaded] = useState<{ generation: string; snapshot: Snapshot } | null>(null);
  const [revision, refresh] = useReducer((value: number) => value + 1, 0);
  const retry = useCallback(() => { setLoaded(null); refresh(); }, []);

  useEffect(() => {
    if (!generation) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Drop the previous session's read-only snapshot on exit.
      setLoaded(null);
      return;
    }
    const setSnapshot = (snapshot: Snapshot) => setLoaded({ generation, snapshot });
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      controller.abort();
      setSnapshot(empty("error"));
    }, 16000);
    let expiry: number | undefined;
    const onFocus = () => {
      if (document.visibilityState === "visible") retry();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    async function load() {
      try {
        const response = await fetch("/api/banking", {
          cache: "no-store", credentials: "same-origin", redirect: "error", signal: controller.signal,
        });
        const next = response.ok ? readBankSnapshot(await response.json(), generation, Date.now(), profile) : empty("error");
        if (controller.signal.aborted) return;
        setSnapshot(next);
        if (next.expiresAt !== null) {
          expiry = window.setTimeout(retry, Math.min(next.expiresAt - Date.now(), 2_147_483_647));
        }
      } catch {
        if (!controller.signal.aborted) setSnapshot(empty("error"));
      } finally {
        window.clearTimeout(timeout);
      }
    }
    void load();
    return () => {
      controller.abort();
      window.clearTimeout(timeout);
      window.clearTimeout(expiry);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [generation, profile, revision, retry]);

  const snapshot = loaded?.generation === generation ? loaded.snapshot : null;
  const view = generation ? snapshot ?? empty("loading") : empty("idle");
  const label = profile === "personal" ? "Meu Pluggy" : profile === "sandbox" ? "Sandbox Pluggy" : "Banco simulado";
  return { label, generation, status: view.status, accounts: view.accounts, transactions: view.transactions,
    balance: view.balance, partial: view.partial, retry };
}
