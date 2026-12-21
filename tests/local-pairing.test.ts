import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { matchesPairingCode, pairingCode, publishOwner } from '../lib/local-pairing.mjs';

test('o código é específico da sessão, titular, geração, origem e armazenamento', () => {
  const secret = 'a'.repeat(64);
  const store = 'store-one';
  const origin = 'http://127.0.0.1:5175';
  const row = { session_id: 'session-one', owner_id: 'email:one', generation: 'generation-one' };
  const code = pairingCode(secret, store, origin, row);
  assert.ok(matchesPairingCode(code, pairingCode(secret, store, origin, row)));
  assert.ok(!matchesPairingCode(code + '=', code));
  for (const different of [
    pairingCode(secret, store, origin, { ...row, session_id: 'session-two' }),
    pairingCode(secret, store, origin, { ...row, owner_id: 'email:two' }),
    pairingCode(secret, store, origin, { ...row, generation: 'generation-two' }),
    pairingCode(secret, 'store-two', origin, row),
    pairingCode(secret, store, 'http://127.0.0.1:5275', row),
    pairingCode('b'.repeat(64), store, origin, row),
  ]) assert.ok(!matchesPairingCode(different, code));
});

test('a publicação concorrente fixa um único titular com o arquivo completo', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'finpilot-owner-'));
  const owner = path.join(dir, 'owner.sha256');
  try {
    const candidates = ['a'.repeat(64), 'b'.repeat(64)];
    const outcomes = await Promise.allSettled(candidates.map(candidate => publishOwner(owner, candidate)));
    assert.equal(outcomes.filter(outcome => outcome.status === 'fulfilled').length, 1);
    const failure = outcomes.find(outcome => outcome.status === 'rejected');
    assert.equal(failure?.reason.code, 'EEXIST');
    assert.equal(await readFile(owner, 'utf8'), candidates[outcomes.findIndex(outcome => outcome.status === 'fulfilled')] + '\n');
    await assert.rejects(publishOwner(owner, 'c'.repeat(64)), { code: 'EEXIST' });
    assert.deepEqual(await readdir(dir), ['owner.sha256']);
  } finally {
    await unlink(owner).catch(error => { if (error.code !== 'ENOENT') throw error; });
    await rmdir(dir);
  }
});
