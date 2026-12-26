import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmailVerificationToken } from 'better-auth/api';
import { authFixture } from './auth-fixture';
import { GET, POST } from '../../app/api/auth/[...all]/route';
import { GET as readState } from '../../app/api/state/route';
import { POST as command } from '../../app/api/command/route';
import { transactionalEmail } from '../../lib/transactional-email.mjs';

test('recuperação, verificação obrigatória e migração de sessão existente', { timeout: 120_000 }, async t => {
  const { pool, auth: legacy, request, cookieOf } = await authFixture(t);
  const old = { name: 'Pessoa fictícia', email: 'legacy@example.test', password: 'Synthetic-password-42!' };
  const post = (path: string, body: unknown, cookie = '') => POST(request('/api/auth/' + path, body, cookie));
  const status = (cookie: string) => GET(request('/api/auth/get-session', undefined, cookie));
  const login = (password: string) => post('sign-in/email', { email: old.email, password });
  const resetRequest = (email: string) => post('request-password-reset', { email });
  const verifyRequest = (email: string) => post('send-verification-email', { email });
  assert.equal((await resetRequest(old.email)).status, 404);
  const registration = await legacy.handler(request('/api/auth/sign-up/email', old));
  assert.equal(registration.status, 200);
  const prior = cookieOf(registration);
  const id = (await registration.json()).user.id;

  process.env.FINPILOT_EMAIL_FLOWS = 'true';
  process.env.FINPILOT_REQUIRE_VERIFIED_EMAIL = 'true';
  let failure = false;
  const inbox: { to: string, token: string }[] = [];
  t.mock.method(transactionalEmail, 'transport', () => async (message: { to: string; text: string }) => {
    if (failure) throw new Error('synthetic-delivery-failure');
    const url = new URL(message.text.split('\n').at(-1)!);
    const token = new URLSearchParams(url.hash.slice(1)).get('token');
    assert.ok(token);
    inbox.push({ to: message.to, token });
  });
  const latest = () => { assert.ok(inbox.length); return inbox.at(-1)!.token; };
  async function generic(response: Response) {
    assert.equal(response.status, 200);
    assert.deepEqual(Object.keys(await response.json()), ['success']);
    assert.equal(response.headers.getSetCookie().length, 0);
  }

  await t.test('sessões legadas, confirmação e reenvio sem enumeração', async () => {
    assert.equal((await login(old.password)).status, 403);
    assert.equal((await status(prior)).status, 403);
    assert.equal((await readState(request('/api/state', undefined, prior))).status, 403);
    assert.equal((await command(request('/api/command', {}, prior))).status, 403);
    assert.equal((await post('change-password', {}, prior)).status, 403);
    await generic(await verifyRequest('missing@example.test'));
    assert.equal(inbox.length, 0);
    await generic(await verifyRequest(old.email));
    const token = latest();
    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    assert.ok(Math.abs(claims.exp - Date.now() / 1000 - 3600) < 10);
    const expired = await createEmailVerificationToken(process.env.BETTER_AUTH_SECRET!, old.email, undefined, -10);
    assert.equal((await post('verify-email', { token: expired })).status, 401);
    assert.equal((await post('verify-email', { token: 'invalid' })).status, 401);
    assert.equal((await GET(request('/api/auth/verify-email'))).status, 405);
    assert.equal((await post('verify-email', { token, callbackURL: 'https://other.invalid' })).status, 400);
    await generic(await post('verify-email', { token }));
    const session = await (await status(prior)).json();
    assert.equal(session.user.id, id);
    assert.equal(session.user.emailVerified, true);
    const newAddress = 'novo@example.test';
    assert.equal((await post('sign-up/email', { ...old, email: newAddress, emailVerified: true })).status, 400);
    await generic(await post('sign-up/email', { ...old, email: newAddress }));
    assert.equal(inbox.at(-1)?.to, newAddress);
    const before = inbox.length;
    await generic(await verifyRequest(newAddress));
    assert.equal(inbox.length, before + 1);
  });

  await t.test('recuperação expira, valida senha, consome o token e preserva o titular', async () => {
    const second = cookieOf(await login(old.password));
    const state = async (cookie: string) => (await readState(request('/api/state', undefined, cookie))).json();
    const initial = await state(prior);
    const saved = await command(request('/api/command', { generation: initial.generation, revision: initial.revision,
      command: { id: 'fixture', type: 'transaction.save', payload: { id: 'fixture', description: 'Teste', type: 'income',
        amount: 123, category: 'outros', date: '2026-12-01', status: 'realized', expenseKind: 'variable' } } }, prior));
    assert.equal(saved.status, 200);
    const before = await state(prior);
    const count = inbox.length;
    await generic(await resetRequest('missing@example.test'));
    assert.equal(inbox.length, count);
    assert.equal((await post('request-password-reset', { email: old.email, redirectTo: 'https://other.invalid/' })).status, 400);
    await generic(await resetRequest(old.email));
    const stale = latest();
    const records = await pool.query('SELECT identifier, "expiresAt" FROM verification WHERE value = $1', [id]);
    assert.equal(records.rows.length, 1);
    assert.ok(!records.rows[0].identifier.includes(stale));
    assert.ok(Math.abs(records.rows[0].expiresAt.getTime() - Date.now() - 1800_000) < 10_000);
    await pool.query('UPDATE verification SET "expiresAt" = now() WHERE value = $1', [id]);
    const next = 'Another-synthetic-password-84!';
    const reset = (token: string, newPassword = next) => post('reset-password', { token, newPassword });
    assert.equal((await reset(stale)).status, 400);
    assert.equal((await reset('invalid')).status, 400);
    await generic(await resetRequest(old.email));
    const valid = latest();
    assert.equal((await resetRequest(old.email)).status, 429);
    assert.equal((await reset(valid, 'short')).status, 400);
    await generic(await reset(valid));
    assert.equal((await reset(valid)).status, 400);
    for (const cookie of [prior, second]) assert.equal((await readState(request('/api/state', undefined, cookie))).status, 401);
    assert.equal((await login(old.password)).status, 401);
    const signedIn = await login(next);
    assert.equal(signedIn.status, 200);
    const current = cookieOf(signedIn);
    assert.equal((await (await status(current)).json()).user.id, id);
    assert.deepEqual((await state(current)).state, before.state);
  });

  await t.test('falha do transporte preserva resposta genérica e log sem destinatário ou link', async sub => {
    failure = true;
    const logged = sub.mock.method(console, 'error', () => {});
    await generic(await resetRequest('novo@example.test'));
    await generic(await resetRequest('ausente@example.test'));
    assert.deepEqual(logged.mock.calls.map(call => call.arguments), [['auth_email_delivery_failed']]);
  });
});
