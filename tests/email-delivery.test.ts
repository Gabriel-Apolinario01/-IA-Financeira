import { fixtureEnv } from './fixture-env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { emailCallbacks, emailFlowsAvailable } from '../lib/transactional-email.mjs';
import { createEmailAuth } from '../lib/auth-config.mjs';

test('sem transporte o serviço fica indisponível e a exigência de verificação falha fechada', (t) => {
  const original = process.env;
  t.after(() => { process.env = original; });
  process.env = { ...fixtureEnv(original), FINPILOT_EMAIL_FLOWS: 'true', FINPILOT_REQUIRE_VERIFIED_EMAIL: 'true',
    BETTER_AUTH_URL: 'https://finpilot.example.test', BETTER_AUTH_SECRET: 'synthetic-only-email-policy-test-secret' };
  assert.equal(emailFlowsAvailable(), false);
  assert.throws(() => createEmailAuth(undefined), /transporte/);
});

test('adaptador limita os campos e mantém a prova no fragmento da origem configurada', async () => {
  const messages: {to: string; text: string; subject: string}[] = [];
  const mail = emailCallbacks('https://finpilot.example.test', async message => { messages.push(message); });
  const data = { user: { email: 'conta@example.test', name: 'Nome privado' }, token: 'synthetic-token', url: 'https://other.invalid/' };
  await mail.sendResetPassword(data);
  await mail.sendVerificationEmail(data);
  for (const [i, message] of messages.entries()) {
    assert.deepEqual(Object.keys(message).sort(), ['subject', 'text', 'to']);
    assert.equal(message.to, data.user.email);
    assert.ok(!message.text.includes(data.user.name) && !message.text.includes(data.url));
    const url = new URL(message.text.split('\n').at(-1)!);
    assert.equal(url.origin + url.pathname, 'https://finpilot.example.test/login/conta/' + (i ? 'confirmar' : 'redefinir'));
    assert.equal(url.search, '');
    assert.equal(url.hash, '#token=synthetic-token');
  }
  assert.equal(messages.length, 2);
});
