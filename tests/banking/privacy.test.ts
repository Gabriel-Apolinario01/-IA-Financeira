import { finpilotEnv } from '../../lib/finpilot-env.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes, createHmac } from 'node:crypto';
import { once } from 'node:events';
import path from 'node:path';
import { mkdir, mkdtemp, readdir, writeFile, readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { authFixture } from '../integration/auth-fixture';

test('Next, Python e PostgreSQL com dois titulares sintéticos', { timeout: 360_000 }, async t => {
  const dotenv = new Set(['.env', '.env.local', '.env.production', '.env.production.local']);
  assert.ok(!(await readdir('.')).some(name => dotenv.has(name.toLowerCase())), 'O ensaio exige um workspace sem dotenv de produção.');
  const { pool, cookieOf } = await authFixture(t);
  const adminUrl = process.env.AZURE_POSTGRES_CONNECTION_STRING!;
  const runtimeUrl = new URL(adminUrl);
  runtimeUrl.username = 'bank_runtime';
  runtimeUrl.password = randomBytes(24).toString('hex');
  await pool.query("CREATE ROLE bank_runtime LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '" + runtimeUrl.password + "'");
  await pool.query(await readFile('banking/schema.sql', 'utf8'));
  await pool.query('GRANT USAGE ON SCHEMA public TO bank_runtime; GRANT SELECT ON las_bank_access TO bank_runtime; ' +
    'GRANT SELECT,INSERT,UPDATE,DELETE ON bank_connections,bank_snapshots,bank_permissions,bank_webhook_receipts TO bank_runtime');
  const store = (await pool.query("UPDATE bank_deployment SET profile='synthetic' RETURNING store_id")).rows[0].store_id;
  await pool.query('GRANT SELECT ON bank_deployment TO bank_runtime');
  const bankPort = Number(process.env.BANK_HTTP_TEST_PORT || 55471);
  const appPort = Number(finpilotEnv('HTTP_TEST_PORT') || 55472);
  const bank = 'http://127.0.0.1:' + bankPort;
  const app = 'http://127.0.0.1:' + appPort;
  const password = randomBytes(20).toString('hex');
  const secret = randomBytes(32).toString('hex');
  const webhookKey = randomBytes(32).toString('hex');
  const allowed = /^(path|pathext|systemroot|windir|temp|tmp|home|userprofile|appdata|localappdata|lang)$/i;
  await mkdir('outputs/bank-privacy', { recursive: true });
  const evidence = path.resolve(await mkdtemp('outputs/bank-privacy/run-'));
  const networkLog = path.join(evidence, 'network.log');
  await writeFile(networkLog, '');
  const env: NodeJS.ProcessEnv = { NODE_ENV: 'production', ...Object.fromEntries(Object.entries(process.env).filter(([k]) => allowed.test(k))),
    FINPILOT_TEST_NETWORK_LOG: networkLog, FINPILOT_BANK_STORE_ID: store, FINPILOT_BANK_PROFILE: 'synthetic', FINPILOT_BANK_SERVICE_SECRET: secret, NEXT_TELEMETRY_DISABLED: '1',
    AI_ENABLED: 'true', AI_PROVIDER: 'groq', GROQ_MODEL: 'synthetic', OPENAI_MODEL: 'synthetic', IMPORT_AI_ENABLED: 'true',
    DOCUMENT_VISION_ENABLED: 'true', GROQ_VISION_MODEL: 'qwen/qwen3.8-27b', OPENAI_API_KEY: 'synthetic-inactive', GROQ_API_KEY: 'synthetic-inactive',
    PLUGGY_CLIENT_ID: 'synthetic-inactive', PLUGGY_CLIENT_SECRET: 'synthetic-inactive',
    AZURE_POSTGRES_CONNECTION_STRING: 'postgresql://invalid.example.invalid/unused' };
  function python() {
    return spawn(process.env.BANK_TEST_PYTHON || 'python', ['-m', 'uvicorn', 'banking.service:app', '--host', '127.0.0.1',
      '--port', String(bankPort), '--no-access-log'], { env: { ...env, BANK_DATABASE_URL: runtimeUrl.href, PYTHONPATH: [path.resolve('tests/banking'), process.cwd()].join(path.delimiter),
      PLUGGY_WEBHOOK_SECRET: webhookKey, BANK_AES_KEY: aes }, stdio: 'ignore', windowsHide: true });
  }
  const aes = randomBytes(32).toString('base64');
  let service = python();
  const next = spawn(process.execPath, ['--import', './tests/banking/network-guard.mjs', 'node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(appPort)],
    { env: { ...env, AZURE_AUTH_MODE: 'email', FINPILOT_SYNTHETIC_DATABASE_URL: adminUrl, FINPILOT_BANK_SERVICE_URL: bank,
      BETTER_AUTH_URL: app, BETTER_AUTH_SECRET: randomBytes(32).toString('hex') }, stdio: 'ignore', windowsHide: true });
  async function stop(child: typeof service) {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const done = once(child, 'exit'); child.kill(); await done;
  }
  async function ready(url: string, expected: number, child: typeof service) {
    for (let i = 0; i < 120; i++) {
      assert.equal(child.exitCode, null, 'O servidor local encerrou antes da prontidão.');
      try { if ((await fetch(url, { signal: AbortSignal.timeout(1000) })).status === expected) return; } catch { /* Startup is still in progress. */ }
      await delay(200);
    }
    assert.fail('Servidor de testes indisponível');
  }
  const api = (url: string, cookie = '', body?: object, method = body ? 'POST' : 'GET', generation = '') =>
    fetch(app + '/api/' + url, { method, redirect: 'error', headers: { cookie, origin: app, 'content-type': 'application/json',
      'x-las-generation': generation }, body: body ? JSON.stringify(body) : undefined });
  async function ok(response: Promise<Response>) {
    const result = await response;
    assert.equal(result.status, 200, result.url + ' ' + result.status); return result.json();
  }
  async function signup(name: string) {
    const result = await api('auth/sign-up/email', '', { name, email: name + '@example.test', password });
    assert.equal(result.status, 200); return cookieOf(result);
  }
  try {
    await ready(bank + '/accounts', 403, service);
    await ready(app + '/api/health', 200, next);
    const alice = await signup('Alice');
    const bob = await signup('Beto');
    const workspace = async () => (await pool.query(
      `SELECT xmin::text AS version, generation, bank_required, bank_store, bank_profile
       FROM workspaces WHERE email_user_id=(SELECT id FROM "user" WHERE lower(email)=$1)`, ['alice@example.test'])).rows[0];
    assert.equal((await api('banking', alice)).status, 409);
    assert.equal(await workspace(), undefined);
    await ok(api('state', alice));
    await ok(api('state', bob));
    const initial = await workspace();
    const first = await ok(api('banking', alice));
    const peer = await ok(api('banking', bob));
    assert.equal(first.profile, 'synthetic');
    const act = (cookie: string, generation: string, body: object) => api('banking', cookie, body, 'POST', generation);
    const ownAct = (body: object) => act(alice, first.generation, body);
    await t.test('consultar contas não cria obrigação nem altera vínculos do espaço', async () => {
      assert.equal(initial.bank_required, false);
      assert.equal(initial.bank_store, null);
      assert.equal(initial.bank_profile, null);
      assert.equal(first.generation, initial.generation);
      assert.equal((await ok(api('banking', alice))).generation, initial.generation);
      assert.equal((await act(alice, peer.generation, { action: 'connect' })).status, 409);
      assert.deepEqual(await workspace(), initial);
    });
    const exportData = (cookie: string) => api('account', cookie, { action: 'export', password });
    async function erase(action: string, generation: string) {
      const attempt = () => api('account', alice, { action, generation, password,
        confirmation: action === 'clear' ? 'EXCLUIR DADOS' : 'EXCLUIR CONTA' }, 'DELETE');
      const response = await attempt();
      if (response.status !== 429) return response;
      const seconds = Number(response.headers.get('retry-after'));
      assert.ok(Number.isInteger(seconds) && seconds >= 1 && seconds <= 60);
      await response.body?.cancel();
      await delay(seconds * 1000 + 250);
      return attempt();
    }
    const link = await ok(ownAct({ action: 'connect' }));
    await t.test('a primeira escrita vincula o armazenamento e a consulta rejeita incompatibilidade', async () => {
      const bound = await workspace();
      assert.equal(bound.bank_required, true);
      assert.equal(bound.bank_store, store);
      assert.equal(bound.bank_profile, 'synthetic');
      await ok(api('banking', alice));
      assert.deepEqual(await workspace(), bound);
      for (const [id, profile] of [[crypto.randomUUID(), 'synthetic'], [store, 'sandbox']]) {
        await pool.query('UPDATE workspaces SET bank_store=$1, bank_profile=$2 WHERE generation=$3', [id, profile, first.generation]);
        const changed = await workspace();
        assert.equal((await api('banking', alice)).status, 409);
        assert.deepEqual(await workspace(), changed);
      }
      await pool.query("UPDATE workspaces SET bank_store=$1, bank_profile='synthetic' WHERE generation=$2", [store, first.generation]);
    });
    const other = await ok(act(bob, peer.generation, { action: 'connect' }));
    const attach = (l: typeof link) => ({ action: 'attach', reference: l.reference, item: l.item });
    await ok(ownAct(attach(link))); await ok(act(bob, peer.generation, attach(other)));
    await t.test('isolamento, revogação, registros independentes e exportação', async () => {
      assert.equal((await act(bob, peer.generation, attach(link))).status, 404);
      await ok(act(bob, peer.generation, { action: 'disconnect', reference: link.reference }));
      assert.equal((await ok(api('banking', alice))).connections.length, 1);
      assert.equal((await ownAct({ action: 'connect', ownerId: 'Beto' })).status, 400);
      await ok(ownAct({ action: 'permissions', grants: { education: true, memory: true, details: true, totals: true, external: false } }));
      const answer = await ok(ownAct({ action: 'insight', month: '2026-12', operation: 'education', useExternal: true }));
      assert.deepEqual(Object.keys(answer), ['summary']);
      const before = await ok(api('state', alice));
      await ok(api('command', alice, { revision: before.revision, generation: before.generation, command: { id: crypto.randomUUID(),
        type: 'transaction.save', payload: { id: 'manual', description: 'Registro manual', type: 'income', date: '2026-12-01',
          amount: 1000, category: 'outros', status: 'realized', expenseKind: 'variable' } } }));
      const updated = await ok(api('state', alice));
      await ok(api('command', alice, { revision: updated.revision, generation: updated.generation, command: { id: crypto.randomUUID(),
        type: 'profile.update', payload: { groqConsent:true, chatMessages:true, chatMetrics:true } } }));
      const diagnosis = await ok(api('diagnosis', alice, { month:'2026-12', question:'Como planejar minha reserva?' }));
      assert.notEqual(diagnosis.mode, 'assisted');
      const chat = await ok(api('chat', alice, { month:'2026-12', question:'Como organizar minha renda?',
        history:['Consulta bancária fictícia'], previousAnswers:[answer.summary], shareMessages:true, shareMetrics:true }, 'POST', first.generation));
      assert.equal(chat.mode, 'local');
      const classification = await ok(api('import-classification', alice, { consent:true,
        rows:[{ line:1, direction:'expense', description:'Compra na instituição fictícia' }] }));
      assert.equal(classification.mode, 'local_rules');
      const data = await ok(exportData(alice));
      assert.equal(data.banking.connections[0].reference, link.reference);
      assert.equal(data.banking.memory.month, '2026-12');
      assert.equal(data.banking.connections[0].transactions[0].amount, '-25.30');
      assert.equal(data.state.transactions.length, 1);
      assert.doesNotMatch(JSON.stringify(data), /"token"|"password"|"itemId"|"secret"/);
      assert.ok(!JSON.stringify(data).includes(other.reference));
      const temporary = await ok(ownAct({ action: 'connect' })); await ok(ownAct(attach(temporary)));
      await ok(ownAct({ action: 'disconnect', reference: temporary.reference }));
      assert.equal((await ownAct(attach(temporary))).status, 404);
      const remaining = await ok(exportData(alice));
      assert.equal(remaining.banking.memory, null); assert.equal(remaining.state.transactions.length, 1);
      assert.equal(remaining.banking.connections.length, 1);
      assert.equal((await api('account', alice, { action: 'export', password: 'invalid' })).status < 400, false);
    });
    if (finpilotEnv('TEST_BROWSER') === 'true') await t.test('Central e contas em desktop e celular', async () => {
      const { chromium } = await import('playwright-core');
      const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge', headless: true });
      try {
        for (const width of [1360, 390]) {
          const context = await browser.newContext({ viewport: { width, height: 900 } });
          const external: string[] = [];
          const errors: string[] = [];
          await context.route('**/*', async route => {
            const url = new URL(route.request().url());
            if (url.protocol.startsWith('http') && url.origin !== app) {
              external.push(url.origin); return route.abort();
            }
            return route.continue();
          });
          await context.addCookies(alice.split('; ').map(part => {
            const at = part.indexOf('='); return { name: part.slice(0, at), value: part.slice(at + 1), url: app };
          }));
          const page = await context.newPage();
          page.on('pageerror', error => errors.push(error.name));
          await page.goto(app + '/?mode=account');
          const nav = (name: string) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).first();
          await nav('Contas').waitFor();
          const dismiss = nav('Agora não'); if (await dismiss.isVisible()) await dismiss.click();
          await nav('Contas').click();
          await page.getByRole('heading', { name: 'Instituição de teste FinPilot' }).waitFor();
          await page.getByRole('region', { name: 'Minhas contas bancárias' }).screenshot({ path: path.join(evidence, 'bank-' + width + '.png') });
          await nav('Configurações').click();
          await page.getByRole('heading', { name: 'Central de privacidade' }).waitFor();
          await page.getByLabel('Senha atual').focus();
          assert.ok(await page.getByLabel('Senha atual').evaluate(el => el === document.activeElement));
          await page.getByLabel('Operação').selectOption('clear');
          await page.getByLabel('Digite EXCLUIR DADOS para confirmar').waitFor();
          assert.ok(await page.getByRole('button', { name: 'Excluir dados financeiros', exact: true }).isDisabled());
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
          await page.getByRole('heading', { name: 'Exportação e exclusão' }).locator('..').screenshot({ path: path.join(evidence, 'privacy-' + width + '.png') });
          assert.deepEqual(external, []); assert.deepEqual(errors, []);
          await context.close();
        }
      } finally { await browser.close(); }
    });
    async function webhook() {
      const body = JSON.stringify({ event: 'item/updated', itemId: link.item, clientUserId: link.reference, eventId: crypto.randomUUID() });
      const ts = Math.floor(Date.now() / 1000);
      const mac = createHmac('sha256', webhookKey).update(ts + '.' + body).digest('hex');
      return fetch(bank + '/webhook', { method: 'POST', body, headers: { 'x-pluggy-signature': 't=' + ts + ',v1=' + mac } });
    }
    await t.test('indisponibilidade, barreira de fechamento, webhook e repetição', async () => {
      await stop(service);
      assert.equal((await exportData(alice)).status, 503);
      assert.equal((await erase('clear', first.generation)).status, 503);
      assert.equal((await api('state', alice)).status, 409);
      assert.equal((await ok(api('account', alice))).closing, 'clear');
      service = python(); await ready(bank + '/accounts', 403, service);
      assert.equal((await webhook()).status, 409);
      const [cleared, late] = await Promise.all([erase('clear', first.generation), webhook()]);
      assert.equal(cleared.status, 200); assert.ok([200,409].includes(late.status));
      assert.equal((await webhook()).status, 200);
      assert.equal((await ownAct({ action: 'connect' })).status, 409);
      assert.equal((await api('account', alice, { action:'delete-account', confirmation:'EXCLUIR CONTA', password }, 'DELETE')).status, 409);
      assert.equal((await erase('clear', first.generation)).status, 409);
      const clean = await ok(exportData(alice));
      assert.deepEqual(clean.banking.connections, []); assert.equal(clean.banking.memory, null);
      assert.deepEqual(clean.state.transactions, []);
      assert.equal((await ok(exportData(bob))).banking.connections[0].reference, other.reference);
    });
    await t.test('exclusão completa, rollback local e sessão revogada', async () => {
      const fresh = await ok(api('banking', alice));
      const last = await ok(act(alice, fresh.generation, { action: 'connect' }));
      await ok(act(alice, fresh.generation, attach(last)));
      await pool.query("CREATE FUNCTION fail_once() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture'; END $$; CREATE TRIGGER fail_once BEFORE DELETE ON \"user\" FOR EACH ROW EXECUTE FUNCTION fail_once()");
      try { assert.equal((await erase('delete-account', fresh.generation)).status, 503); }
      finally { await pool.query('DROP TRIGGER fail_once ON "user"'); }
      assert.equal((await pool.query('SELECT 1 FROM bank_connections WHERE reference=$1', [last.reference])).rowCount, 0);
      assert.equal((await api('banking', alice)).status, 409);
      assert.equal((await erase('delete-account', fresh.generation)).status, 200);
      assert.equal((await api('state', alice)).status, 401);
      assert.equal((await act(alice, fresh.generation, attach(last))).status, 401);
      assert.equal((await pool.query('SELECT 1 FROM bank_snapshots s LEFT JOIN bank_connections c USING(reference) WHERE c.reference IS NULL')).rowCount, 0);
      assert.equal((await ok(exportData(bob))).banking.connections.length, 1);
    });
    assert.equal(await readFile(networkLog, 'utf8'), '', 'Tentativa de tráfego externo durante o ensaio');
    console.info('Evidência sintética:', path.relative(process.cwd(), evidence));
  } finally { await stop(next); await stop(service); }
});
