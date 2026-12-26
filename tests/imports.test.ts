import assert from 'node:assert/strict';
import test from 'node:test';
import { parseImport, executeFinanceCommand, possibleMatches, confirmedImportRows, SPREADSHEET_IMPORT_HELP } from '../lib/imports';
import { emptyState } from '../lib/demo';
import type { Command } from '../lib/types';

const csv = 'data;descricao;valor\n29/10/2026;Mercado;-42,35\n2026-10-29;Salário;1.234,56';
const command = (content = csv, id = 'import1'): Command => ({ id, type: 'import.commit', payload: { name: 'extrato.csv', content, account: 'Principal', locale: 'br', accepted: [2,3] } });

test('partial imports retain only approved fields and can import remaining rows after serialization', async () => {
  const request = command(); request.payload.accepted = [2];
  const first = await executeFinanceCommand(emptyState(), request);
  assert.equal(first.importBatches![0].rows.length, 1);
  assert.ok(!JSON.stringify(first).includes('Salário'));
  assert.ok(!JSON.stringify(first).includes('raw'));
  const second = await executeFinanceCommand(JSON.parse(JSON.stringify(first)), command(csv, 'remaining'));
  assert.equal(second.transactions.length, 2);
  assert.equal(second.importBatches![1].duplicates, 1);
  assert.deepEqual(second.importBatches![1].rows.map(r => r.line), [3]);
  await assert.rejects(executeFinanceCommand(second, command(csv, 'again')), /já importado/);
  const undone = await executeFinanceCommand(second, { id:'undo', type:'import.revert', payload:{id:'import1'} });
  assert.equal(undone.transactions.length, 1);
  const restored = await executeFinanceCommand(undone, {id:'restore',type:'import.restore',payload:{id:'import1'}});
  assert.equal(restored.transactions.length, 2);
});

test('identical files are independent across financial accounts with unique transaction IDs', async () => {
  const first = await executeFinanceCommand(emptyState(),command());
  const other = command(csv,'other'); other.payload.account = 'Secundaria';
  const second = await executeFinanceCommand(first,other);
  assert.equal(second.transactions.length,4);
  assert.equal(new Set(second.transactions.map(t=>t.id)).size,4);
  const undone = await executeFinanceCommand(second,{id:'undo',type:'import.revert',payload:{id:'other'}});
  assert.deepEqual(undone.transactions,first.transactions);
});

test('legacy batches hide rejected rows without mutating stored history and still deduplicate', async () => {
  const request=command();request.payload.accepted=[2];
  const first=await executeFinanceCommand(emptyState(),request);
  first.importBatches![0].rows=parseImport('a.csv',csv).rows;
  const before=JSON.stringify(first);
  assert.deepEqual(confirmedImportRows(first.importBatches![0]).map(r=>r.line),[2]);
  assert.equal(JSON.stringify(first),before);
  const remaining=await executeFinanceCommand(first,command(csv,'remaining'));
  assert.equal(remaining.transactions.length,2);
});

test('reverted lines remain reserved until their original batch is restored', async () => {
  const request=command();request.payload.accepted=[2];
  const first=await executeFinanceCommand(emptyState(),request);
  const undone=await executeFinanceCommand(first,{id:'undo',type:'import.revert',payload:{id:'import1'}});
  await assert.rejects(executeFinanceCommand(undone,{...request,id:'again'}),/já importado/);
  const remaining=await executeFinanceCommand(undone,command(csv,'remaining'));
  assert.equal(remaining.transactions.length,1);
});
test('CSV parses exact cents, quoted delimiters, TSV and rejects malformed data', () => {
  assert.deepEqual(parseImport('a.csv', csv).rows.map(r => r.amount), [-4235,123456]);
  assert.equal(parseImport('a.csv', 'data;descricao;valor\n2026-10-29;"Loja; Centro";-0,01').rows[0].description, 'Loja; Centro');
  assert.equal(parseImport('a.tsv', 'data\tdescricao\tvalor\n2026-10-29\tLoja\t-0,01').rows[0].amount, -1);
  assert.ok(parseImport('a.csv', 'data;descricao;valor\n2026-02-30;Loja;12,00').rows[0].error);
  assert.ok(parseImport('a.csv', 'data;descricao;valor\n2026-10-29;Loja;12,345').rows[0].error);
  assert.throws(() => parseImport('a.csv', 'data;descricao;valor\n2026-10-29;"Loja;12,00'));
  assert.throws(() => parseImport('a.xlsm', csv));
  assert.throws(() => parseImport('a.csv', '\0binary'));
});
test('commit has immutable provenance, hashes content server-side, and can undo/restore', async () => {
  const original = emptyState();
  const state = await executeFinanceCommand(original, command());
  assert.equal(original.transactions.length, 0);
  assert.equal(state.transactions.length, 2);
  assert.equal(state.transactions[0].origin?.line, 2);
  assert.match(state.importBatches![0].hash, /^[a-f0-9]{64}$/);
  await assert.rejects(executeFinanceCommand(state, command(csv, 'import2')), /já importado/);
  await assert.rejects(executeFinanceCommand(state, { id:'edit', type:'transaction.save', payload:{ ...state.transactions[0], amount:1 } }), /importado/);
  const undone = await executeFinanceCommand(state, { id:'undo', type:'import.revert', payload:{ id:'import1' } });
  assert.equal(undone.transactions.length, 0);
  const restored = await executeFinanceCommand(undone, { id:'restore', type:'import.restore', payload:{ id:'import1' } });
  assert.deepEqual(restored.transactions, state.transactions);
  assert.equal(restored.importBatches![0].audit.length, 3);
});
const ofx = (fitid: string, memo = 'Mercado') => `<OFX><STMTRS><CURDEF>BRL<BANKTRANLIST><STMTTRN><DTPOSTED>20261029120000[-3:BRT]<TRNAMT>-42.35<FITID>${fitid}<MEMO>${memo}</STMTTRN></BANKTRANLIST></STMTRS></OFX>`;
test('OFX SGML/XML parses and FITID is scoped to the named account', async () => {
  const request = (content: string, account = 'Principal', id = 'ofx1'): Command => ({ id, type:'import.commit', payload:{ name:'a.ofx', content, account, accepted:[1] } });
  const first = await executeFinanceCommand(emptyState(), request(ofx('fit1')));
  assert.equal(first.transactions[0].amount, 4235);
  await assert.rejects(executeFinanceCommand(first, request(ofx('fit1').replace('-42.35', '-99.99'), 'Principal', 'conflict')), /identificador externo/);
  const second = await executeFinanceCommand(first, request(ofx('fit1','Mercado alterado'), 'Principal', 'ofx2'));
  assert.equal(second.transactions.length, 1);
  assert.equal(second.importBatches![1].duplicates, 1);
  const other = await executeFinanceCommand(second, request(ofx('fit1','Outra conta'), 'Secundaria', 'ofx3'));
  assert.equal(other.transactions.length, 2);
  assert.equal(parseImport('a.ofx', ofx('x').replace('<CURDEF>BRL', '<CURDEF>BRL</CURDEF>').replace('<TRNAMT>-42.35', '<TRNAMT>-42.35</TRNAMT>')).rows[0].amount, -4235);
  assert.throws(() => parseImport('a.ofx', ofx('x').replace('BRL','USD')));
  assert.throws(() => parseImport('a.ofx', '<!DOCTYPE x>'+ofx('x')));
});
test('ambiguous rows need selection; possible matches never delete another record', async () => {
  const state = await executeFinanceCommand(emptyState(), command());
  assert.equal(possibleMatches(parseImport('a.csv', csv).rows[0],state.transactions).length, 1);
  const request = command(csv+'\n2026-10-30;Café;-10,00','second');
  request.payload.accepted = [4];
  const next = await executeFinanceCommand(state, request);
  assert.equal(next.transactions.length, 3);
  assert.equal(next.importBatches![1].ignored, 2);
  request.payload.accepted = [999];
  await assert.rejects(executeFinanceCommand(emptyState(), request), /inválidas/);
});

test('CSV identifies ledger columns and rejects ambiguous mappings', () => {
  const split = parseImport('banco.tsv', 'Data da movimentação\tHistórico\tValor do débito\tValor do crédito\n2026-10-29\tCompra\t42,35\t\n2026-10-30\tCrédito\t\t200,00\n2026-10-30\tSaldo final\t\t157,65');
  assert.equal(split.source, 'csv');
  assert.deepEqual(split.columns, { date: 'Data da movimentação', description: 'Histórico', debit: 'Valor do débito', credit: 'Valor do crédito' });
  assert.deepEqual(split.rows.slice(0, 2).map(row => row.amount), [-4235, 20000]);
  assert.match(split.rows[2].error!, /saldo ou total/);
  for (const header of ['data;date;descricao;valor', 'data;descricao;valor;débito;crédito', 'data;descricao;débito', 'data;descricao;valor;extra;extra']) {
    assert.throws(() => parseImport('extrato.csv', `${header}\n2026-10-29;Compra;1,00`), /[Cc]abeçalhos/);
  }
  assert.throws(() => parseImport('extrato.csv', 'data;descricao;valor'), /não contém lançamentos/);
});

test('the import boundary rejects spreadsheets, binary input, and invalid selections without mutating state', async () => {
  for (const name of ['Extrato.XLSX', 'Extrato.xls', 'Extrato.xlsm', 'Extrato.ods']) {
    assert.throws(() => parseImport(name, csv), { message: SPREADSHEET_IMPORT_HELP });
  }
  assert.throws(() => parseImport('a\n.csv', csv), /nome de arquivo válido/);
  assert.throws(() => parseImport('a.csv', csv + '\u009f'), /binário/);
  assert.throws(() => parseImport('a.csv', 'é'.repeat(50_001)), /100 KB/);
  const state = emptyState();
  const before = structuredClone(state);
  for (const patch of [{ account: '   ' }, { accepted: [] }, { accepted: [2, 2] }, { accepted: [2.1] }]) {
    const request = command();
    Object.assign(request.payload, patch);
    await assert.rejects(executeFinanceCommand(state, request));
  }
  assert.deepEqual(state, before);
});

test('exact FITID repeats are counted once and a conflicting FITID invalidates both lines', async () => {
  const single = ofx('fit1');
  const block = single.match(/<STMTTRN>.*<\/STMTTRN>/)![0];
  const content = single.replace('</BANKTRANLIST>', block + '</BANKTRANLIST>');
  const request: Command = { id: 'repeated', type: 'import.commit', payload: { name: 'extrato.ofx', content, account: 'Principal', accepted: [1] } };
  const state = await executeFinanceCommand(emptyState(), request);
  assert.equal(state.transactions.length, 1);
  assert.equal(state.importBatches![0].duplicates, 1);
  assert.equal(state.importBatches![0].ignored, 0);
  const conflict = content.replace(block + block, block + block.replace('-42.35', '-42.36'));
  const rows = parseImport('extrato.ofx', conflict).rows;
  assert.equal(rows.length, 2);
  for (const row of rows) assert.match(row.error!, /identificador externo se repete/);
  await assert.rejects(executeFinanceCommand(emptyState(), { ...request, payload: { ...request.payload, content: conflict } }), /linhas inválidas/);
});

test('manual review saves editable fields while preserving imported provenance', async () => {
  const state = emptyState();
  const request = command();
  request.payload.accepted = [2];
  request.payload.natures = { 2: 'expense' };
  request.payload.edits = { 2: { description: 'Compra revisada', category: 'alimentacao' } };
  const next = await executeFinanceCommand(state, request);
  const [transaction] = next.transactions;
  assert.equal(transaction.description, 'Compra revisada');
  assert.equal(transaction.category, 'alimentacao');
  assert.equal(transaction.nature, 'expense');
  assert.equal(transaction.amount, 4235);
  assert.equal(transaction.date, '2026-10-29');
  assert.deepEqual(transaction.origin, {
    account: 'Principal', batchId: 'import1', currency: 'BRL', externalId: undefined,
    line: 2, originalDescription: 'Mercado', timezone: 'America/Sao_Paulo',
  });
  assert.equal(confirmedImportRows(next.importBatches![0])[0].description, 'Mercado');
  assert.ok(!JSON.stringify(next).includes('Salário'));
  await assert.rejects(executeFinanceCommand(state, { ...request, payload: { ...request.payload, edits: { 2: { amount: 1 } } } }), /Campo de revisão não permitido/);
  await assert.rejects(executeFinanceCommand(state, { ...request, payload: { ...request.payload, natures: { 2: 'income' } } }), /natureza e a direção/);
});

test('manual columns use original positions and reserve confirmed lines after remapping', async () => {
  const content = 'Dia;Texto;BRL;BRL\n2026-11-01;Teste;-10,50;20,00';
  const mapping = {date: 0, description: 1, amount: 2};
  const request = command(content);
  Object.assign(request.payload, {mapping, accepted: [2], natures: {2:'expense'}});
  const unchecked = { ...request.payload };
  delete unchecked.natures;
  await assert.rejects(executeFinanceCommand(emptyState(), { ...request, payload: unchecked }), /natureza/);
  const saved = await executeFinanceCommand(emptyState(), request);
  const batch = saved.importBatches![0];
  assert.equal(batch.rows[0].amount, -1050);
  assert.equal(batch.transactions[0].origin?.originalDescription, 'Teste');
  const retry = {...request, id:'remap', payload:{...request.payload, mapping:{...mapping, amount:3}, natures:{2:'income'}}};
  await assert.rejects(executeFinanceCommand(saved, retry), /já importado/);
  for (const invalid of [null, [], {...mapping, amount:1}, {...mapping, amount:4}, {...mapping, extra:3}, {...mapping, amount:'2'}]) {
    await assert.rejects(executeFinanceCommand(emptyState(), {...request, payload:{...request.payload, mapping:invalid}}), /coluna/);
  }
});

test('manual TSV split columns preserve debit and credit signs', () => {
  const content = 'Dia\tTexto\tD\tC\n2026-11-01\tTeste\t11,05\t\n2026-11-02\tTeste\t\t12,34';
  const parsed = parseImport('teste.tsv', content, 'auto', {date:0, description:1, debit:2, credit:3});
  assert.deepEqual(parsed.rows.map(row => row.amount), [-1105,1234]);
});
