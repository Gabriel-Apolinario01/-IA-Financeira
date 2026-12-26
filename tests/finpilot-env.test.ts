import assert from 'node:assert/strict';
import test from 'node:test';
import { aiConfig } from '../lib/ai-config';
import { bankOwner, bankService, personalOwner } from '../lib/bank-service';
import { bankServiceCredentials, finpilotEnv } from '../lib/finpilot-env.mjs';
import { createEmailAuth } from '../lib/auth-config.mjs';
import { createPostgresPool } from '../lib/postgres-config.mjs';
import { emailFlowsAvailable, transactionalEmail } from '../lib/transactional-email.mjs';
import { fixtureEnv } from './fixture-env.mjs';

test('aliases preservam vazio, ausência e duplicatas idênticas, sem expor valores em conflitos', () => {
  assert.equal(finpilotEnv('BANK_PERSONAL_OWNER', {}), undefined);
  assert.equal(finpilotEnv('BANK_PERSONAL_OWNER', { LAS_BANK_PERSONAL_OWNER: '' }), '');
  assert.equal(finpilotEnv('BANK_PERSONAL_OWNER', { FINPILOT_BANK_PERSONAL_OWNER: '', LAS_BANK_PERSONAL_OWNER: '' }), '');
  assert.throws(() => finpilotEnv('BANK_PERSONAL_OWNER', {
    FINPILOT_BANK_PERSONAL_OWNER: '', LAS_BANK_PERSONAL_OWNER: 'owner',
  }), /conflitante/);
  assert.throws(() => bankServiceCredentials({
    FINPILOT_BANK_SERVICE_SECRET: 'new-value', LAS_BANK_SERVICE_SECRET: 'old-value',
  }), { message: 'Configuração conflitante para FINPILOT_BANK_SERVICE_SECRET e LAS_BANK_SERVICE_SECRET.' });
});

for (const prefix of ['FINPILOT_', 'LAS_']) {
  test(prefix + ' preserva titular, bloqueio da IA, PostgreSQL local e verificação obrigatória', t => {
    const inherited = process.env;
    t.after(() => { process.env = inherited; });
    process.env = {
      NODE_ENV: 'test', AZURE_AUTH_MODE: 'email', AI_ENABLED: 'true',
      BETTER_AUTH_URL: 'http://127.0.0.1:5174', BETTER_AUTH_SECRET: 'test'.repeat(10),
      [prefix + 'BANK_PROFILE']: 'personal', [prefix + 'BANK_PERSONAL_OWNER']: bankOwner('email:test'),
      [prefix + 'EMAIL_FLOWS']: 'true', [prefix + 'REQUIRE_VERIFIED_EMAIL']: 'true',
    };
    assert.equal(personalOwner('email:test'), true);
    assert.equal(personalOwner('email:other'), false);
    assert.equal(aiConfig().enabled, 'false');
    delete process.env[prefix + 'BANK_PROFILE'];
    process.env[prefix + 'BANK_STORAGE_PROFILE'] = 'personal';
    assert.equal(aiConfig().enabled, 'false');
    process.env.AZURE_POSTGRES_CONNECTION_STRING = 'postgresql://test:example@invalid.test/db';
    assert.throws(() => createPostgresPool(), /127\.0\.0\.1/);
    process.env[prefix + 'BANK_PROFILE'] = 'synthetic';
    process.env[prefix + 'SYNTHETIC_DATABASE_URL'] = 'postgresql://test:example@invalid.test/db';
    assert.throws(() => createPostgresPool(), /127\.0\.0\.1/);
    t.mock.method(transactionalEmail, 'transport', () => async () => {});
    assert.equal(emailFlowsAvailable(), true);
    assert.equal(createEmailAuth(undefined).options.emailAndPassword.requireEmailVerification, true);
  });

  test(prefix + ' não envia o segredo bancário para uma URL exclusiva do outro prefixo', async t => {
    const inherited = process.env;
    t.after(() => { process.env = inherited; });
    const other = prefix === 'FINPILOT_' ? 'LAS_' : 'FINPILOT_';
    const base = 'http://127.0.0.1:7777';
    const secret = 'x'.repeat(32);
    process.env = { NODE_ENV: 'test', FINPILOT_BANK_PROFILE: 'synthetic', FINPILOT_BANK_STORE_ID: 'store',
      [prefix + 'BANK_SERVICE_URL']: base, [other + 'BANK_SERVICE_SECRET']: secret };
    const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({}));
    await assert.rejects(bankService('email:test', 'g', '/accounts'), { status: 503 });
    assert.equal(fetch.mock.callCount(), 0);
    process.env[other + 'BANK_SERVICE_URL'] = base;
    assert.deepEqual(bankServiceCredentials(), { base, secret });
    await bankService('email:test', 'g', '/accounts');
    assert.equal(fetch.mock.callCount(), 1);
  });
}

test('fixtures isolam os dois prefixos e preservam as opções do executor', () => {
  const env = fixtureEnv({
    NODE_ENV: 'test', FINPILOT_BANK_PROFILE: 'personal', LAS_BANK_PROFILE: 'synthetic',
    FINPILOT_BANK_SERVICE_SECRET: 'dummy', LAS_SYNTHETIC_DATABASE_URL: 'dummy',
    LAS_REQUIRE_VERIFIED_EMAIL: 'true', FINPILOT_EMAIL_FLOWS: 'true',
    LAS_VALIDATION_PG_ROOT: 'fixture-dir', FINPILOT_TEST_BROWSER: 'true',
  });
  assert.deepEqual(env, { NODE_ENV: 'test', LAS_VALIDATION_PG_ROOT: 'fixture-dir', FINPILOT_TEST_BROWSER: 'true' });
  assert.equal(finpilotEnv('VALIDATION_PG_ROOT', env), 'fixture-dir');
});
