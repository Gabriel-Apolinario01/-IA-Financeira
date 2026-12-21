import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { authFixture } from './auth-fixture';
import { POST as authPost } from '../../app/api/auth/[...all]/route';
import { GET as readState } from '../../app/api/state/route';
import { POST as pair } from '../../app/api/banking/pair/route';
import { matchesPairingCode, pairingCode, pairingEmailSql } from '../../lib/local-pairing.mjs';

test('o pareamento exige bootstrap local, sessão recente e o mesmo titular no PostgreSQL', { timeout: 60_000 }, async (t) => {
  const { pool, request, cookieOf } = await authFixture(t);
  const store = randomUUID();
  const origin = 'http://127.0.0.1:5175';
  const secret = 'a'.repeat(64);
  Object.assign(process.env, {
    BETTER_AUTH_URL: origin, LAS_BANK_PAIRING: '1', LAS_BANK_PERSONAL_OWNER: '',
    LAS_BANK_PROFILE: 'personal', LAS_BANK_STORE_ID: store, LAS_BANK_SERVICE_SECRET: secret,
  });
  await pool.query(await readFile(new URL('../../banking/schema.sql', import.meta.url), 'utf8'));
  await pool.query("UPDATE bank_deployment SET profile='personal', store_id=$1 WHERE singleton", [store]);
  await pool.query(`
    CREATE ROLE pairing_app NOSUPERUSER NOBYPASSRLS;
    GRANT SELECT, UPDATE ON session, "user", workspaces TO pairing_app;
    GRANT SELECT ON bank_deployment TO pairing_app;
  `);

  async function createAccount(email: string) {
    const signup = await authPost(request('/api/auth/sign-up/email', { email, name: email, password: 'Synthetic test passphrase 725' }));
    assert.equal(signup.status, 200);
    const cookie = cookieOf(signup);
    const state = await readState(request('/api/state', undefined, cookie));
    assert.equal(state.status, 200);
    return { cookie, generation: (await state.json()).generation };
  }

  const aliceEmail = 'alice-pair@example.test';
  const bobEmail = 'bob-pair@example.test';
  const alice = await createAccount(aliceEmail);
  const bob = await createAccount(bobEmail);
  function issue(generation: string, cookie = '', source = origin) {
    const req = request('/api/banking/pair', { generation }, cookie, source);
    req.headers.set('host', '127.0.0.1:5175');
    return pair(req);
  }
  assert.equal((await issue(alice.generation)).status, 401);
  assert.equal((await issue(alice.generation, alice.cookie, 'https://wrong.invalid')).status, 403);
  assert.equal((await issue(alice.generation, bob.cookie)).status, 409);
  assert.equal((await issue('obsolete-generation', alice.cookie)).status, 409);
  process.env.LAS_BANK_PERSONAL_OWNER = 'b'.repeat(64);
  assert.equal((await issue(alice.generation, alice.cookie)).status, 404);
  process.env.LAS_BANK_PERSONAL_OWNER = '';

  const issued = await issue(alice.generation, alice.cookie);
  assert.equal(issued.status, 200);
  assert.equal(issued.headers.get('cache-control'), 'private, no-store');
  const { code, expiresAt } = await issued.json();
  assert.ok(Date.parse(expiresAt) > Date.now());
  async function accepted(email: string) {
    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      await db.query('SET LOCAL ROLE pairing_app');
      const { rows } = await db.query(pairingEmailSql, [store, email]);
      return rows.some(row => matchesPairingCode(code, pairingCode(secret, store, origin, row)));
    } finally {
      try { await db.query('ROLLBACK'); }
      finally { db.release(); }
    }
  }
  assert.ok(await accepted(aliceEmail));
  assert.ok(!await accepted(bobEmail));
  await pool.query("UPDATE workspaces SET bank_closing='delete-account' WHERE generation=$1", [alice.generation]);
  assert.equal((await issue(alice.generation, alice.cookie)).status, 409);
  assert.ok(!await accepted(aliceEmail));
  await pool.query("UPDATE workspaces SET bank_closing=NULL WHERE generation=$1", [alice.generation]);
  await pool.query(`UPDATE session SET "createdAt"="createdAt" - interval '11 minutes'
    WHERE "userId"=(SELECT id FROM "user" WHERE email=$1)`, [aliceEmail]);
  assert.equal((await issue(alice.generation, alice.cookie)).status, 409);
  assert.ok(!await accepted(aliceEmail));
  await pool.query('DELETE FROM session WHERE "userId"=(SELECT id FROM "user" WHERE email=$1)', [aliceEmail]);
  assert.equal((await issue(alice.generation, alice.cookie)).status, 401);
  assert.ok(!await accepted(aliceEmail));
});
