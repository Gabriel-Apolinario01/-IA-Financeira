import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { fork } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { readFile, mkdtemp, unlink, rmdir, readdir, writeFile } from 'node:fs/promises';
import { authFixture } from './auth-fixture';
import { POST as authPost } from '../../app/api/auth/[...all]/route';
import { GET as readState } from '../../app/api/state/route';
import { POST as pair } from '../../app/api/banking/pair/route';
import { installationUnused, pairingCode, pairingTargetSql, preparePairingLock, startPairingSupervisor } from '../../lib/local-pairing.mjs';

test('o pareamento exige bootstrap local, sessão recente e o mesmo titular no PostgreSQL', { timeout: 60_000 }, async (t) => {
  const { pool, request, cookieOf } = await authFixture(t);
  const store = randomUUID();
  await preparePairingLock(pool);
  const origin = 'http://127.0.0.1:5175';
  const code = pairingCode();
  Object.assign(process.env, {
    BETTER_AUTH_URL: origin, FINPILOT_BANK_PAIRING: '1', FINPILOT_BANK_PERSONAL_OWNER: '',
    FINPILOT_BANK_PROFILE: 'personal', FINPILOT_BANK_STORE_ID: store,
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
  const target = (await pool.query(pairingTargetSql, [store, aliceEmail])).rows[0];
  const directory = await mkdtemp(path.join(tmpdir(), 'finpilot-pairing-'));
  const ownerFile = path.join(directory, 'owner.sha256');
  const child = fork(new URL('./local-pairing-worker.ts', import.meta.url), [], {
    execArgv: ['--import', 'tsx'],
    // The test fixture swaps process.env; pass the URL explicitly to the subprocess on every OS.
    env: { ...process.env, BETTER_AUTH_URL: origin },
  });
  t.after(async () => {
    if (child.connected) child.disconnect();
    await unlink(ownerFile).catch(error => { if (error.code !== 'ENOENT') throw error; });
    await rmdir(directory);
  });

  type Result = { type: string; id: string; status: number; data: object; cache: string };
  async function submit(account = alice, value = code, source = origin, host = '127.0.0.1:5175') {
    const id = randomUUID();
    return new Promise<number>((resolve, reject) => {
      function receive(message: Result) {
        if (message.type !== 'response' || message.id !== id) return;
        child.off('message', receive);
        try {
          assert.equal(message.cache, 'private, no-store');
          if (message.status === 200) assert.deepEqual(message.data, { linked: true });
          else assert.deepEqual(Object.keys(message.data), ['error']);
          assert.ok(!JSON.stringify(message.data).includes(code));
          resolve(message.status);
        } catch (error) { reject(error); }
      }
      child.on('message', receive);
      child.send({ type: 'post', id, body: { generation: account.generation, code: value }, cookie: account.cookie, origin: source, host });
    });
  }

  const app = {
    async connect() {
      const client = await pool.connect();
      await client.query('SET ROLE pairing_app');
      return { query: client.query.bind(client), release() { client.release(true); } };
    },
  };
  function start(expiresAt = Date.now() + 60_000) {
    return startPairingSupervisor(child, { app, admin: pool, ownerFile, store, origin, target, code, expiresAt });
  }
  // An environment flag alone cannot enable the endpoint without the supervisor channel.
  assert.equal((await pair(request('/api/banking/pair', { generation: alice.generation, code }, alice.cookie))).status, 404);
  assert.equal(await installationUnused(pool, ownerFile), true);
  const config = path.join(directory, 'personal.json');
  await writeFile(config, 'not even JSON', { flag: 'wx' });
  try {
    assert.equal(await installationUnused(pool, ownerFile), false);
  } finally { await unlink(config); }
  await pool.query('UPDATE workspaces SET bank_required=true WHERE generation=$1', [bob.generation]);
  assert.equal(await installationUnused(pool, ownerFile), false);
  await pool.query('UPDATE workspaces SET bank_required=false WHERE generation=$1', [bob.generation]);
  const interrupted = start();
  await pool.query("INSERT INTO bank_permissions(owner_id, grants) VALUES ('synthetic', '{}')");
  assert.equal(await installationUnused(pool, ownerFile), false);
  assert.equal(await submit(), 503);
  assert.equal(await interrupted.finished, 'restore');
  interrupted.close();
  await pool.query("DELETE FROM bank_permissions WHERE owner_id='synthetic'");
  const expired = start(Date.now() - 1);
  assert.equal(await expired.finished, 'expired');
  assert.equal(await submit(), 410);
  expired.close();
  const attempts = start();
  assert.equal(await submit({ ...alice, cookie: '' }), 401);
  assert.equal(await submit(alice, code, 'https://wrong.invalid'), 403);
  assert.equal(await submit(alice, code, origin, 'localhost:5175'), 403);
  assert.equal(await submit(alice, 'a'.repeat(513)), 413);
  assert.equal(await submit(alice, 'short'), 400);
  assert.equal(await submit({ ...alice, generation: 'obsolete' }), 409);
  assert.equal(await submit({ ...bob, generation: alice.generation }), 409);
  assert.equal(await submit(bob), 409);
  assert.equal(await submit(bob, pairingCode()), 409);
  for (let i = 0; i < 4; i++) assert.equal(await submit(alice, pairingCode()), 403);
  assert.equal(await submit(alice, pairingCode()), 429);
  assert.equal(await attempts.finished, 'locked');
  assert.equal(await submit(), 410);
  attempts.close();

  const rejected = start();
  await pool.query("UPDATE workspaces SET bank_closing='delete-account' WHERE generation=$1", [alice.generation]);
  assert.equal(await submit(), 409);
  await pool.query("UPDATE workspaces SET bank_closing=NULL,bank_store=$2 WHERE generation=$1", [alice.generation, randomUUID()]);
  assert.equal(await submit(), 409);
  await pool.query("UPDATE workspaces SET bank_store=NULL WHERE generation=$1", [alice.generation]);
  await pool.query(`UPDATE session SET "createdAt"="createdAt" - interval '11 minutes'
    WHERE "userId"=(SELECT id FROM "user" WHERE email=$1)`, [aliceEmail]);
  assert.equal(await submit(), 409);
  await pool.query('UPDATE session SET "createdAt"=now()');
  // Hold an uncommitted revocation. The route sees the session, but the final
  // SELECT FOR SHARE must wait for the revocation and reject the same proof.
  const revocation = await pool.connect();
  try {
    await revocation.query('BEGIN');
    await revocation.query('DELETE FROM session WHERE "userId"=(SELECT id FROM "user" WHERE email=$1)', [aliceEmail]);
    const sent = new Promise<void>(resolve => child.once('message', () => resolve()));
    const submitted = submit();
    await sent;
    await revocation.query('COMMIT');
    assert.equal(await submitted, 410);
    assert.equal(await rejected.finished, 'expired');
    assert.equal(await submit(), 401);
  } finally {
    revocation.release(true);
    rejected.close();
  }
  assert.deepEqual(await readdir(directory), []);

  const login = await authPost(request('/api/auth/sign-in/email', { email: aliceEmail, password: 'Synthetic test passphrase 725' }));
  assert.equal(login.status, 200);
  alice.cookie = cookieOf(login);
  const accepted = start();
  assert.deepEqual((await Promise.all([submit(), submit()])).sort(), [200, 410]);
  assert.equal(await accepted.finished, 'linked');
  assert.equal(await submit(), 410);
  accepted.close();
  const stopped = once(child, 'exit');
  child.disconnect();
  await stopped;
  assert.equal(await readFile(ownerFile, 'utf8'), createHash('sha256').update(target.owner_id).digest('hex') + '\n');
  // Partial restore, before the first provider configuration or bank write.
  await unlink(ownerFile);
  await preparePairingLock(pool);
  assert.equal(await installationUnused(pool, ownerFile), false);
  assert.equal((await pool.query("SELECT has_schema_privilege('pairing_app','finpilot_local','USAGE') AS access")).rows[0].access, false);
});
