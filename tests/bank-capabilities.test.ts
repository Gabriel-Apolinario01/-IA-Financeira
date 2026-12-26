import assert from 'node:assert/strict';
import test from 'node:test';
import { bankCapabilities, connectionResult } from '../lib/bank-capabilities';
import { contextTour } from '../lib/tour-steps';

test('só o perfil explícito define o canal de conexão', () => {
  for (const id of [undefined, '', 'production', 'other', 'constructor', '__proto__']) {
    assert.equal(bankCapabilities(id).method, 'disabled');
  }
  assert.equal(bankCapabilities('synthetic').method, 'simulation');
  assert.equal(bankCapabilities('sandbox').method, 'widget');
  assert.equal(bankCapabilities('personal').method, 'passport');
  assert.equal(bankCapabilities('personal').daily, true);
});

test('somente a confirmação da fotografia indica sucesso', () => {
  for (const status of ['expired','revoked','stale','pending','unavailable',undefined]) {
    assert.doesNotMatch(connectionResult(status), /conectada|concluída/);
  }
  assert.match(connectionResult('ready'), /conectada/);
  assert.match(connectionResult('ready', true), /concluída/);
});

test('ajuda de contas destaca somente os controles presentes', () => {
  const guided = contextTour('accounts', true, () => true, 'personal');
  assert.deepEqual(guided.map(s => s.target), ['bank-connect', 'bank-import']);
  assert.match(guided[0].description, /Conectar conta/);
  assert.match(guided[1].description, /CSV.*OFX/);
  assert.doesNotMatch(contextTour('accounts', true, () => false)[0].description, /Meu Pluggy|Passport/);
  assert.equal(contextTour('accounts', true, () => false)[0].target, 'page-accounts');
});
