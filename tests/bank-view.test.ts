import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { readBankSnapshot } from "../components/finpilot/bank-view";

const now = Date.parse("2026-12-12T12:00:00Z");

function connection() {
  const account = { id: randomUUID(), name: "Conta fictícia", type: "BANK", currencyCode: "BRL", balance: "100.25" };
  return {
    reference: randomUUID(), institution: "Instituição fictícia", revocationPending: false,
    updated: "2026-12-12T10:00:00.123456+00:00", expires: null as string | null,
    accounts: [account],
    transactions: [{
      id: randomUUID(), accountId: account.id, description: "Compra fictícia", category: "Supermarket",
      amount: "-25.30", currencyCode: "BRL", status: "POSTED", date: "2026-12-03T00:00:00Z",
    }],
  };
}

function read(...connections: ReturnType<typeof connection>[]) {
  return readBankSnapshot({ enabled: true, profile: "synthetic", generation: "current", connections }, "current", now);
}

test("a visão lê apenas snapshots sintéticos habilitados, sem confundir saldo desconhecido com zero", () => {
  for (const config of [{ enabled: false }, { enabled: true, profile: "sandbox" }, { enabled: true }]) {
    const view = readBankSnapshot({ ...config, connections: [connection()] }, "current", now);
    assert.equal(view.status, "unavailable");
    assert.equal(view.balance, null);
    assert.deepEqual(view.transactions, []);
  }
  assert.equal(read().balance, null);
  const item = connection();
  item.accounts[0].balance = "0";
  assert.equal(read(item).balance, 0);
});

test("saldo atual e fluxo são independentes e usam centavos, sinal e data civil do provedor", () => {
  const first = connection();
  const second = connection();
  second.accounts[0].balance = "-0.010";
  second.transactions[0].amount = "0.29";
  second.transactions[0].date = "2026-12-31T23:59:59-03:00";
  const view = read(first, second);
  assert.equal(view.status, "ready");
  assert.equal(view.balance, 10024);
  assert.equal(view.accounts[0].updated, first.updated);
  assert.deepEqual(view.transactions.map(row => row.amount), [-2530, 29]);
  assert.deepEqual(view.transactions.map(row => row.date), ["2026-12-03", "2026-12-31"]);
  assert.equal(view.transactions[0].category, "Supermarket");
  assert.equal(view.transactions[1].accountKey, view.accounts[1].key);
  assert.deepEqual(read(first, second), view);
});

test("cartões, investimentos, outras moedas e movimentos sem vínculo ou ainda pendentes ficam fora", () => {
  const item = connection();
  for (const change of [{ type: "CREDIT" }, { currencyCode: "USD" }]) {
    const account = { ...item.accounts[0], id: randomUUID(), ...change };
    item.accounts.push(account);
    item.transactions.push({ ...item.transactions[0], id: randomUUID(), accountId: account.id });
  }
  for (const change of [{ status: "PENDING" }, { currencyCode: "USD" }, { accountId: randomUUID() }]) {
    item.transactions.push({ ...item.transactions[0], id: randomUUID(), ...change });
  }
  const view = read({ ...item, ...{ investments: [{ balance: "99.00" }] } });
  assert.equal(view.balance, 10025);
  assert.equal(view.accounts.length, 1);
  assert.equal(view.transactions.length, 1);
});

test("revogação ou expiração exclui detalhes e impede apresentar uma posição parcial como total", () => {
  const active = connection();
  active.expires = "2026-12-12T12:01:00Z";
  const revoked = { ...connection(), revocationPending: true };
  const expired = { ...connection(), expires: "2026-12-12T12:00:00Z" };
  const view = read(active, revoked, expired);
  assert.equal(view.partial, true);
  assert.equal(view.expiresAt, now + 60000);
  assert.equal(view.balance, null);
  assert.deepEqual(view.transactions, read(active).transactions);
  assert.deepEqual(view.accounts, read(active).accounts);
});

test("a troca de geração entre abas ou uma identificação ausente suprime o retrato bancário", () => {
  for (const generation of [undefined, "", "another"]) {
    const snapshot = readBankSnapshot({ enabled: true, profile: "synthetic", generation, connections: [connection()] }, "current", now);
    assert.equal(snapshot.status, "error");
    assert.equal(snapshot.balance, null);
    assert.deepEqual(snapshot.accounts, []);
    assert.deepEqual(snapshot.transactions, []);
  }
});

test("somas mensais fora da precisão suportada não chegam aos indicadores", () => {
  const large = connection();
  large.transactions[0].amount = "-90071992547409.91";
  assert.equal(read(large, connection()).status, "error");
});

test("saldo ausente, centavos imprecisos, registros ambíguos e valores inseguros não geram totais", () => {
  const item = connection();
  for (const balance of ["", "NaN", "1.001", "1e3", "90071992547409.92"]) {
    item.accounts[0].balance = balance;
    assert.equal(read(item).status, "error");
  }
  const valid = connection();
  assert.equal(read(valid, valid).balance, null);
  assert.equal(read({ ...valid, transactions: [...valid.transactions, ...valid.transactions] }).status, "error");
  const large = connection();
  large.accounts[0].balance = "90071992547409.91";
  assert.equal(read(large, valid).status, "error");
});
