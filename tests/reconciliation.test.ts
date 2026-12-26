import { fixtureEnv } from './fixture-env.mjs';
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { candidates, reviewSummary, suggestCategory } from "../lib/reconciliation";
import { readBankSnapshot } from "../components/finpilot/bank-view";
import { bankOwner, personalOwner } from "../lib/bank-service";
import { aiConfig } from "../lib/ai-config";
import type { Transaction } from "../lib/types";

const month = "2026-12";
const tx = { date: "2026-12-03", description: "Supermercado", amount: -2530, key: "a", category: null };
const manual: Transaction = { id: "1", type: "expense", date: tx.date, amount: 2530, description: "Compras",
  status: "realized", expenseKind: "variable", category: "outros" };
const origin: Transaction["origin"] = { currency: "BRL", batchId: "a", line: 1, originalDescription: "Outra",
  timezone: "America/Sao_Paulo", account: "B" };

test("data e valor só sugerem vínculos e não somam extrato, OCR e manual", () => {
  const records: Transaction[] = [manual, { ...manual, id: "doc_1" }, { ...manual, id: "b", origin },
    { ...manual, id: "planned", status: "planned" }, { ...manual, id: "other", type: "income" }];
  assert.equal(candidates(tx, records).length, 3);
  assert.equal(reviewSummary([tx], records, month).pending, 1);
  const match = { ...tx, review: { kind: "match" as const, localId: manual.id } };
  const result = reviewSummary([match, match], records, month);
  assert.equal(result.matched, 1);
  assert.equal(result.expense, 0);
  assert.equal(reviewSummary([match], [{ ...manual, amount: 2600 }], month).pending, 1);
  assert.equal(reviewSummary([match], [], month).pending, 1);
  assert.equal(reviewSummary([match, { ...match, key: "b" }], records, month).pending, 1);
});

test("só movimentos independentes são adicionais e cada chave conta uma vez", () => {
  const entry = { ...tx, review: { kind: "individual" as const } };
  const result = reviewSummary([entry, entry, { ...entry, key: "b", amount: 5500 },
    { ...tx, key: "c", review: { kind: "transfer" } }, { ...tx, key: "d", review: { kind: "invoice" } },
    { ...tx, key: "neutral", amount: 0 }, { ...tx, key: "e" }, { ...entry, key: "f", date: "2026-11-03" }], [], month);
  assert.deepEqual(result, { pending: 1, matched: 0, excluded: 2, count: 5, extra: 2, income: 5500, expense: 2530 });
  assert.equal(suggestCategory(tx), "alimentacao");
  assert.equal(suggestCategory({ ...tx, description: "Estorno Supermercado" }), "outros");
  assert.equal(suggestCategory({ ...tx, description: "Farmácia" }), "saude");
});

test("perfil e geração explícitos, vencimento e revisão da categoria sem alterar o original", () => {
  const id = randomUUID(), accountId = randomUUID();
  const review = { kind: "individual", category: "alimentacao" };
  const item = { reference: randomUUID(), updated: "2026-12-03T12:00:00Z", expires: null, status: "ready",
    revocationPending: false, institution: "Fictícia", reviews: { [id]: review },
    accounts: [{ id: accountId, name: "Conta", type: "BANK", currencyCode: "BRL", balance: "100.23" }],
    transactions: [{ ...tx, id, accountId, date: tx.date + "T12:00:00Z", status: "POSTED", amount: "-25.30", currencyCode: "BRL" }] };
  for (const profile of ["personal", "sandbox"]) {
    const envelope = { profile, generation: "a", connections: [item], enabled: true };
    assert.equal(readBankSnapshot(envelope, "a").status, "unavailable");
    assert.equal(readBankSnapshot(envelope, "b", 1, profile).transactions.length, 0);
    assert.equal(readBankSnapshot(envelope, "a", 1, profile).transactions[0].category, "Alimentação");
    assert.equal(item.transactions[0].category, null);
    assert.equal(readBankSnapshot({ ...envelope, connections: [{ ...item, status: "expired" }] }, "a", 1, profile).balance, null);
  }
});

test("apenas o titular local selecionado acessa o perfil pessoal, com IA externa bloqueada", t => {
  const env = process.env;
  t.after(() => { process.env = env; });
  process.env = { ...fixtureEnv(env), FINPILOT_BANK_PROFILE: "personal", AI_ENABLED: "true", AZURE_AUTH_MODE: "email",
    FINPILOT_BANK_PERSONAL_OWNER: bankOwner("email:1") };
  assert.ok(personalOwner("email:1"));
  assert.ok(!personalOwner("email:2"));
  assert.equal(aiConfig().enabled, "false");
  process.env.AZURE_AUTH_MODE = "app-service";
  assert.ok(!personalOwner("email:1"));
});
