import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { validPersonalLabels } from '../lib/personal-labels.mjs';
import { matchesPairingCode, pairingCode, publishOwner } from '../lib/local-pairing.mjs';

test('cada janela administrativa gera um código aleatório de uso único', () => {
  const code = pairingCode();
  assert.match(code, /^[A-Za-z0-9_-]{16}$/);
  assert.ok(matchesPairingCode(code, code));
  assert.ok(!matchesPairingCode(code + '=', code));
  assert.ok(!matchesPairingCode(code, pairingCode()));
});

test('apelidos administrativos rejeitam identificadores e credenciais inclusive parciais no texto', () => {
  const config = { PLUGGY_CLIENT_ID: 'xy', PLUGGY_CLIENT_SECRET: 'API-test', PLUGGY_WEBHOOK_SECRET: 'fixture-key' };
  assert.ok(validPersonalLabels(config, 2));
  assert.ok(validPersonalLabels({ ...config, PLUGGY_PERSONAL_LABELS: ['Diária', 'Reserva'] }, 2));
  for (const labels of [
    null, 'Diária', [''], [null], ['Uma', 'Duas'], ['\u200d'], ['a'.repeat(41)], [' Casa'],
    ['Conta XY'], ['Olá api-test'], ['fixture-key!'], ['ID 31Cb62F0-9387-4422-a84e-49073849659b'],
    ['id 31cb62f093874422a84e49073849659b ok'],
  ]) assert.equal(validPersonalLabels({ ...config, PLUGGY_PERSONAL_LABELS: labels }, 1), false);
  assert.equal(validPersonalLabels({ ...config, PLUGGY_PERSONAL_LABELS: ['Casa', 'casa'] }, 2), false);
});

test('publicação expirada ou cancelada não instala nem deixa arquivos temporários', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'finpilot-expired-'));
  const owner = path.join(dir, 'owner.sha256');
  try {
    const deadline = Date.now() + (process.platform === 'win32' ? 25 : 0);
    await assert.rejects(publishOwner(owner, 'a'.repeat(64), { deadline }), { code: 'EXPIRED' });
    const cancellation = new AbortController();
    const pending = publishOwner(owner, 'a'.repeat(64), { signal: cancellation.signal });
    cancellation.abort();
    await assert.rejects(pending, { name: 'AbortError' });
    assert.deepEqual(await readdir(dir), []);
  } finally {
    await rmdir(dir);
  }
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
