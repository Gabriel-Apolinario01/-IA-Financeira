import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { contextTour, documentTour, mainTour } from '../lib/tour-steps';

test('account tour reaches all ten areas in order without leaving the workspace', () => {
  const steps = mainTour(true);
  const areas = steps.flatMap(step => step.view ? [step.view] : []);
  assert.deepEqual([...new Set(areas)], ['overview', 'transactions', 'accounts', 'savings', 'goals', 'learn', 'assistant', 'settings']);
  assert.deepEqual(steps.filter(step => step.view === 'settings').map(step => step.target),
    ['account-security', 'page-settings', 'account-privacy']);
  assert.equal(steps.find(step => step.title === 'Seu chat financeiro')?.target, 'chat-question');
});

test('accounts help describes the active environment', () => {
  const describeAccounts = (account: boolean, profile?: string) =>
    contextTour('accounts', account, () => false, profile)[0].description;
  assert.match(describeAccounts(false, 'personal'), /demonstração.*fictícios/);
  assert.match(describeAccounts(true, 'synthetic'), /instituição fictícia/);
  assert.match(describeAccounts(true, 'sandbox'), /Sandbox da Pluggy.*fictícios/);
  assert.match(describeAccounts(true, 'personal'), /conexão real.*autorização de leitura/);
  assert.match(describeAccounts(true), /disponibilidade/);
  assert.ok(mainTour(false).every(step => step.target !== 'account-security'));
});

test('contextual help keeps the current view and reflects the document state', () => {
  assert.equal(contextTour('savings', true, () => false)[0].target, 'savings-intro');
  assert.equal(contextTour('goals', true, () => false)[0].target, 'goals-summary');
  assert.ok(contextTour('settings', true, () => false).every(step => step.view === undefined));
  assert.deepEqual(contextTour('transactions', true, () => false).map(step => step.target), ['history-tabs']);
  assert.deepEqual(documentTour(true, target => target === 'document-extract').map(step => step.target),
    ['document-upload', 'document-extract']);
  assert.match(documentTour(false, () => false)[0].description, /Entre em uma conta/);
});
