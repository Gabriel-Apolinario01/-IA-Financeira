import { fixtureEnv } from './fixture-env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { bankOwner, exportBankData } from '../lib/bank-service';
import { explainMonth } from '../lib/explanations';
import { demoState } from '../lib/demo';

test('exportação rejeita resposta parcial, outro titular ou outra geração mesmo com HTTP 200', async t => {
  const env = process.env;
  t.after(() => { process.env = env; });
  const generation = randomUUID();
  const owner = 'email:synthetic';
  process.env = { ...fixtureEnv(env), FINPILOT_BANK_PROFILE: 'synthetic', FINPILOT_BANK_STORE_ID: randomUUID(),
    FINPILOT_BANK_SERVICE_URL: 'http://127.0.0.1:7777', FINPILOT_BANK_SERVICE_SECRET: 'x'.repeat(32) };
  const valid = { complete: true, subject: bankOwner(owner), generation, snapshotAt: new Date().toISOString(),
    connections: [], preferences: { education:false, totals:false, details:false, memory:false, external:false }, memory:null };
  let body: unknown;
  t.mock.method(globalThis, 'fetch', async () => Response.json(body));
  for (body of [null, {}, { ...valid, complete:false }, { ...valid, subject:'other' }, { ...valid, generation:'old' }]) {
    await assert.rejects(exportBankData(owner, generation), {status:503});
  }
  body = {...valid, injectedSecret:'synthetic'};
  assert.equal(JSON.stringify(await exportBankData(owner, generation)).includes('injectedSecret'),false);
});

test('agregado misto segue o diagnóstico local com consentimento histórico ativo', async t => {
  const mixed = demoState();
  mixed.profile.groqConsent = true;
  mixed.transactions[0].origin = { batchId:'fixture', line:1, account:'Fictícia', currency:'BRL',
    timezone:'America/Sao_Paulo', originalDescription:'Sintética' };
  const fetcher = t.mock.method(globalThis, 'fetch', async () => Response.json({}));
  const result = await explainMonth(mixed, '2026-12', 'Como planejar minha reserva?', {provider:'groq', enabled:'true', key:'fake', model:'fixture'});
  assert.equal(fetcher.mock.callCount(),0);
  assert.notEqual(result.mode, 'assisted');
});
