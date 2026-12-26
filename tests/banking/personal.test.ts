import { finpilotEnv } from '../../lib/finpilot-env.mjs';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { tmpdir } from 'node:os';
import { pairingCode, pairingTargetSql, preparePairingLock, startPairingSupervisor } from '../../lib/local-pairing.mjs';
import { authFixture } from '../integration/auth-fixture';

const app = 'http://127.0.0.1:55569';
const bank = 'http://127.0.0.1:55570';
const item = '10000000-0000-4000-8000-000000000001';
const institution = 'Instituição Pessoal Fictícia';
const providerRead = ['auth', 'item', 'accounts', 'investments', 'transactions:1', 'transactions:2'];

test('perfil pessoal com Next de produção, FastAPI e PostgreSQL locais', { timeout: 240_000 }, async t => {
  // Next loads these files implicitly, so use a workspace without local dotenv files.
  const dotenv = new Set(['.env', '.env.local', '.env.production', '.env.production.local']);
  assert.ok(!(await readdir('.')).some(name => dotenv.has(name.toLowerCase())), 'O ensaio exige um workspace sem dotenv de produção.');
  process.env.TEST_POSTGRES_PORT = '55568';
  const { pool, auth, cookieOf } = await authFixture(t);
  const adminDsn = process.env.AZURE_POSTGRES_CONNECTION_STRING!;
  const runtimeDsn = new URL(adminDsn);
  assert.equal(runtimeDsn.host, '127.0.0.1:55568');
  runtimeDsn.username = 'bank_personal_runtime';
  runtimeDsn.password = randomBytes(24).toString('hex');
  await pool.query(`CREATE ROLE bank_personal_runtime LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '${runtimeDsn.password}'`);
  await pool.query(await readFile('banking/schema.sql', 'utf8'));
  const { store_id: store } = (await pool.query("UPDATE bank_deployment SET profile='personal' RETURNING store_id")).rows[0];
  await pool.query(`GRANT USAGE ON SCHEMA public TO bank_personal_runtime;
    GRANT SELECT ON las_bank_access, bank_deployment TO bank_personal_runtime;
    GRANT SELECT, INSERT, UPDATE, DELETE ON bank_connections, bank_snapshots, bank_permissions, bank_webhook_receipts TO bank_personal_runtime`);

  const password = randomBytes(20).toString('hex');
  const register = (name: string) => auth.api.signUpEmail({ body: { name, email: name.toLowerCase() + '@example.test', password } });
  const { user: aliceUser } = await register('Alice');
  const { user: bobUser } = await register('Beto');
  const subject = (id: string) => createHash('sha256').update('email:' + id).digest('hex');

  await mkdir('outputs/ui/personal', { recursive: true });
  const evidence = path.resolve(await mkdtemp('outputs/ui/personal/run-'));
  const networkLog = path.join(evidence, 'network.log');
  const providerLog = path.join(evidence, 'provider.log');
  const scenario = path.join(evidence, 'scenario.txt');
  await Promise.all([writeFile(networkLog, ''), writeFile(providerLog, ''), writeFile(scenario, 'initial')]);
  const allowed = /^(path|pathext|systemroot|windir|temp|tmp|home|userprofile|appdata|localappdata|lang)$/i;
  const secret = randomBytes(32).toString('hex');
  const env: NodeJS.ProcessEnv = { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => allowed.test(key))),
    NODE_ENV: 'production', FINPILOT_TEST_NETWORK_LOG: networkLog, FINPILOT_BANK_STORE_ID: store,
    FINPILOT_BANK_PROFILE: 'personal', FINPILOT_BANK_PERSONAL_OWNER: subject(aliceUser.id), FINPILOT_BANK_SERVICE_SECRET: secret,
  };
  const children: ChildProcess[] = [];
  function start(command: string, args: string[], environment: NodeJS.ProcessEnv) {
    const child = spawn(command, args, { env: environment, windowsHide: true,
      stdio: environment.FINPILOT_BANK_PAIRING === '1' ? ['ignore', 'ignore', 'ignore', 'ipc'] : 'ignore' });
    children.push(child);
    let spawnError: Error | undefined;
    child.once('error', error => { spawnError = error; });
    return async (url: string, status: number) => {
      for (let attempt = 0; attempt < 150; attempt++) {
        if (spawnError) throw spawnError;
        assert.equal(child.exitCode, null, `Processo encerrou enquanto aguardava ${url}`);
        try {
          const response = await fetch(url, { signal: AbortSignal.timeout(750), redirect: 'error' });
          await response.body?.cancel();
          if (response.status === status) return;
        } catch { /* O servidor ainda pode estar inicializando. */ }
        await delay(200);
      }
      assert.fail(`Servidor indisponível em ${url}`);
    };
  }
  async function api(endpoint: string, { cookie = '', body, method = body ? 'POST' : 'GET', generation = '', options = false }:
    { cookie?: string; body?: object; method?: string; generation?: string; options?: boolean } = {}) {
    return fetch(app + '/api/' + endpoint, {
      method, body: body ? JSON.stringify(body) : undefined, redirect: 'error', signal: AbortSignal.timeout(65_000),
      headers: { cookie, origin: app, 'content-type': 'application/json', 'x-las-generation': generation,
        ...(options ? { 'x-las-options': '1' } : {}) },
    });
  }
  async function ok(response: Promise<Response>) {
    const result = await response;
    assert.equal(result.status, 200, new URL(result.url).pathname);
    return result.json();
  }
  async function status(response: Promise<Response>, expected: number) {
    const result = await response;
    assert.equal(result.status, expected, new URL(result.url).pathname);
    await result.body?.cancel();
  }
  async function signIn(email: string) {
    const response = await api('auth/sign-in/email', { body: { email, password } });
    assert.equal(response.status, 200, 'Autenticação sintética');
    const cookie = cookieOf(response);
    assert.ok(cookie);
    await response.body?.cancel();
    return cookie;
  }
  const workspace = async (id: string) => (await pool.query(
    `SELECT xmin::text AS version, generation, bank_required, bank_store, bank_profile, bank_closing
     FROM workspaces WHERE owner_id=$1`, ['email:' + id])).rows[0];
  const storage = async () => (await pool.query(`SELECT
    (SELECT count(*)::int FROM bank_connections) AS connections,
    (SELECT count(*)::int FROM bank_snapshots) AS snapshots,
    (SELECT count(*)::int FROM bank_permissions) AS permissions,
    (SELECT count(*)::int FROM bank_webhook_receipts) AS receipts`)).rows[0];
  const providerCalls = async () => (await readFile(providerLog, 'utf8')).trim().split(/\r?\n/).filter(Boolean);

  try {
    const bankReady = start(process.env.BANK_TEST_PYTHON || 'python', ['-B', '-m', 'uvicorn', 'personal_fixture:app',
      '--host', '127.0.0.1', '--port', '55570', '--no-access-log'],
    { ...env, PYTHONPATH: [path.resolve('tests/banking'), process.cwd()].join(path.delimiter),
      BANK_DATABASE_URL: runtimeDsn.href, BANK_AES_KEY: randomBytes(32).toString('base64'),
      PLUGGY_CLIENT_ID: 'fixture-id', PLUGGY_CLIENT_SECRET: 'fixture-secret', PLUGGY_PERSONAL_ITEMS: item, PLUGGY_PERSONAL_LABELS: JSON.stringify(['Conta de teste']),
      FINPILOT_PERSONAL_PROVIDER_LOG: providerLog, FINPILOT_PERSONAL_SCENARIO: scenario });
    const nextArgs = ['--import', './tests/banking/network-guard.mjs',
      'node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', '55569'];
    const nextEnv = { ...env, AZURE_AUTH_MODE: 'email', AZURE_POSTGRES_CONNECTION_STRING: adminDsn, AZURE_POSTGRES_SSL: 'false',
      FINPILOT_BANK_SERVICE_URL: bank, BETTER_AUTH_URL: app, BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
      NEXT_TELEMETRY_DISABLED: '1', AI_ENABLED: 'false', FINPILOT_EMAIL_FLOWS: 'false', FINPILOT_REQUIRE_VERIFIED_EMAIL: 'false' };
    await bankReady(bank + '/accounts', 403);
    if (finpilotEnv('TEST_BROWSER') === 'true') await t.test('Contas oculta administração e o assistente isolado confirma o titular uma única vez', async () => {
      const pairingReady = start(process.execPath, nextArgs, { ...nextEnv, FINPILOT_BANK_PERSONAL_OWNER: '', FINPILOT_BANK_PAIRING: '1' });
      const pairingServer = children.at(-1)!;
      await pairingReady(app + '/api/health', 200);
      const { user } = await register('Teste');
      const { chromium } = await import('playwright-core');
      const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge', headless: true });
      try {
        const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 320, height: 760 } });
        const blocked: string[] = [];
        await context.route('**/*', route => {
          if (new URL(route.request().url()).origin === app) return route.continue();
          blocked.push('external');
          return route.abort();
        });
        const login = await context.request.post(app + '/api/auth/sign-in/email', {
          headers: { origin: app }, data: { email: user.email, password },
        });
        assert.equal(login.status(), 200);
        const page = await context.newPage();
        page.setDefaultTimeout(15000);
        await page.goto(app + '/?mode=account');
        const button = (name: string) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).first();
        await button('Agora não').click();
        await button('Contas').click();
        await button('Importar extrato').waitFor();
        const accounts = page.locator('.fp-bank');
        assert.doesNotMatch(await accounts.innerText(), /código|terminal|vinculação|API|servidor/i);
        const { rows: [target] } = await pool.query(pairingTargetSql, [store, user.email]);
        const ownerFile = path.join(await mkdtemp(path.join(tmpdir(), 'finpilot-owner-')), 'owner.sha256');
        const code = pairingCode();
        await preparePairingLock(pool);
        const control = startPairingSupervisor(pairingServer, { app: pool, ownerFile, store, origin: app,
          target, code, expiresAt: Date.now() + 60_000 });
        try {
          await page.goto(app + '/admin/vincular');
          const input = page.getByLabel('Código do terminal');
          await input.waitFor();
          await page.screenshot({ path: path.join(evidence, 'admin-320.png'), fullPage: true });
          await input.fill(pairingCode());
          await button('Confirmar vínculo').click();
          await page.getByRole('alert').waitFor();
          await input.fill(code);
          await button('Confirmar vínculo').click();
          await page.getByText('Conta local vinculada com sucesso.').waitFor();
          assert.equal(await control.finished, 'linked');
          assert.ok((await readFile(ownerFile, 'utf8')).trim() === subject(user.id));
          const replay = await context.request.post(app + '/api/banking/pair', {
            headers: { origin: app }, data: { code, generation: target.generation },
          });
          assert.equal(replay.status(), 410);
        } finally { control.close(); }
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        assert.equal((await workspace(user.id)).bank_required, false);
        assert.deepEqual(await providerCalls(), []);
        assert.deepEqual(blocked, []);
      } finally {
        await browser.close();
        const stopped = once(pairingServer, 'exit');
        pairingServer.kill();
        await stopped;
      }
    });
    const appReady = start(process.execPath, nextArgs, nextEnv);
    await appReady(app + '/api/health', 200);
    const alice = await signIn(aliceUser.email);
    const bob = await signIn(bobUser.email);
    const banking = (cookie = alice, options = true) => api('banking', { cookie, options });
    const act = (generation: string, body: object, cookie = alice) => api('banking', { cookie, generation, body });
    const exported = (cookie: string) => api('account', { cookie, body: { action: 'export', password } });
    const erase = (cookie: string, generation: string, action = 'clear') => api('account', { cookie, method: 'DELETE',
      body: { action, generation, password, confirmation: action === 'clear' ? 'EXCLUIR DADOS' : 'EXCLUIR CONTA' } });

    await status(banking(''), 401);
    await status(api('banking/pair', { cookie: alice, body: { generation: 'none', code: pairingCode() } }), 404);
    await status(banking(), 409);
    assert.equal(await workspace(aliceUser.id), undefined);
    await ok(api('state', { cookie: alice }));
    const bobState = await ok(api('state', { cookie: bob }));
    const before = await workspace(aliceUser.id);
    const empty = { connections: 0, snapshots: 0, permissions: 0, receipts: 0 };

    await t.test('GET pessoal usa somente leitura e opções explícitas', async () => {
      assert.equal(before.bank_required, false);
      assert.equal(before.bank_store, null);
      assert.equal(before.bank_profile, null);
      const withoutOptions = await ok(banking(alice, false));
      assert.equal(withoutOptions.enabled, true);
      assert.equal(withoutOptions.profile, 'personal');
      assert.equal('options' in withoutOptions, false);
      const view = await ok(banking());
      assert.deepEqual(view.connections, []);
      assert.deepEqual(view.options.slots, [1]);
      assert.deepEqual(view.options.labels, ['Conta de teste']);
      assert.equal(view.options.configured, true);
      assert.match(view.options.selection, /^[0-9a-f]{64}$/);
      assert.ok(!JSON.stringify(view).includes(item));
      assert.match((await banking()).headers.get('cache-control') || '', /private.*no-store/);
      assert.deepEqual(await workspace(aliceUser.id), before);
      assert.deepEqual(await storage(), empty);
      assert.deepEqual(await providerCalls(), []);
    });

    const unbound = await ok(banking());
    await t.test('exportação e limpeza antes de vincular preservam uma instalação utilizável', async () => {
      const data = await ok(exported(alice));
      assert.deepEqual(data.banking.connections, []);
      assert.equal(data.banking.memory, null);
      assert.deepEqual(await workspace(aliceUser.id), before);
      await ok(erase(alice, before.generation));
      const cleared = await workspace(aliceUser.id);
      assert.notEqual(cleared.generation, before.generation);
      assert.equal(cleared.bank_closing, null);
      assert.deepEqual((await ok(banking())).options.slots, [1]);
      assert.deepEqual(await storage(), empty);
      assert.deepEqual(await providerCalls(), []);
    });

    const view = await ok(banking());
    const generation = view.generation;
    const selection = view.options.selection;
    const connect = { action: 'personal', slot: 1, selection };
    await t.test('segundo titular mantém dados manuais e privacidade sem acesso bancário', async () => {
      const bobBefore = await workspace(bobUser.id);
      assert.deepEqual(await ok(banking(bob)), { enabled: false, connections: [] });
      await status(act(bobState.generation, connect, bob), 403);
      assert.deepEqual(await workspace(bobUser.id), bobBefore);
      await status(fetch(bank + '/personal/options', { redirect: 'error', signal: AbortSignal.timeout(5000), headers: {
        authorization: 'Bearer ' + secret, 'x-las-owner': subject(bobUser.id), 'x-las-generation': bobState.generation,
        'x-las-profile': 'personal', 'x-las-store': store,
      } }), 403);
      await ok(api('command', { cookie: bob, body: { revision: bobState.revision, generation: bobState.generation,
        command: { id: crypto.randomUUID(), type: 'transaction.save', payload: {
          id: 'manual-ficticio', description: 'Registro manual do segundo titular', type: 'income', date: '2026-12-01',
          amount: 1000, category: 'outros', status: 'realized', expenseKind: 'variable',
        } } } }));
      const data = await ok(exported(bob));
      assert.deepEqual(data.banking, { connections: [], preferences: null, memory: null });
      assert.equal(data.state.transactions[0].description, 'Registro manual do segundo titular');
      await ok(erase(bob, bobState.generation));
      const cleared = await workspace(bobUser.id);
      assert.equal(cleared.bank_required, false);
      assert.equal(cleared.bank_store, null);
      assert.equal(cleared.bank_profile, null);
      assert.notEqual(cleared.generation, bobState.generation);
      assert.deepEqual((await ok(exported(bob))).state.transactions, []);
      assert.deepEqual(await providerCalls(), []);
    });

    await status(act(generation, { action: 'connect' }), 403);
    await status(act(generation, { ...connect, item }), 400);
    await status(act(before.generation, connect), 409);
    await status(act(generation, { ...connect, selection: unbound.options.selection }), 409);
    assert.deepEqual(await providerCalls(), []);
    async function connectThroughBrowser() {
      const { chromium } = await import('playwright-core');
      const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge', headless: true });
      try {
        const blocked: string[] = [];
        for (const [cookie, permitted] of [[bob, false], [alice, true]] as const) {
          const context = await browser.newContext({ viewport: { width: 390, height: 844 },
            colorScheme: permitted ? 'dark' : 'light', serviceWorkers: 'block' });
          await context.route('**/*', route => {
            if (new URL(route.request().url()).origin === app) return route.continue();
            blocked.push('external');
            return route.abort();
          });
          await context.addCookies(cookie.split('; ').map(part => {
            const at = part.indexOf('=');
            return { name: part.slice(0, at), value: part.slice(at + 1), url: app };
          }));
          const page = await context.newPage();
          page.setDefaultTimeout(15_000);
          await page.goto(app + '/?mode=account');
          const button = (name: string) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).first();
          await button('Agora não').click();
          await button('Contas').click();
          await button('Conectar conta').click();
          const dialog = page.getByRole('dialog');
          await dialog.waitFor();
          if (!permitted) {
            await dialog.getByRole('heading', { name: 'Conexão indisponível' }).waitFor();
            assert.doesNotMatch(await page.locator('.fp-bank').innerText(), /Passport|Pluggy|Conta de teste|código|terminal/i);
            assert.equal(await dialog.getByRole('link').count(), 0);
            await context.close();
            continue;
          }
          assert.equal(await dialog.getByRole('link', { name: 'Abrir Meu Pluggy' }).getAttribute('href'),
            'https://passport.pluggy.ai/');
          await dialog.screenshot({ path: path.join(evidence, 'passport-390.png') });
          await button('Já autorizei').click();
          await dialog.getByLabel('Conexão disponível').waitFor();
          assert.equal(await dialog.locator('option:checked').innerText(), 'Conta de teste');
          await dialog.screenshot({ path: path.join(evidence, 'consent-390.png') });
          await button('Voltar').click();
          await button('Cancelar').click();
          await page.getByText('Conexão cancelada.').waitFor();
          assert.deepEqual(await providerCalls(), []);
          await button('Conectar conta').click();
          await button('Já autorizei').click();
          const pending = page.waitForResponse(res => res.url() === app + '/api/banking' && res.request().method() === 'POST');
          await button('Vincular e consultar').click();
          const confirmation = await pending;
          assert.equal(confirmation.status(), 200);
          await page.getByText(/Conta conectada\. Confira/).waitFor();
          await page.getByRole('heading', { name: institution }).waitFor();
          await button('Conectar conta').click();
          await dialog.getByRole('heading', { name: 'Conexão indisponível' }).waitFor();
          assert.equal(await dialog.getByRole('link').count(), 0);
          assert.deepEqual(blocked, []);
          // Read Playwright's response before the finally block closes Chrome.
          return await confirmation.json();
        }
        assert.fail('Não abriu a conta do titular');
      } finally { await browser.close(); }
    }

    const linked = finpilotEnv('TEST_BROWSER') === 'true'
      ? await connectThroughBrowser() : await ok(act(generation, connect));
    await t.test('vínculo pessoal importa páginas do provedor e exporta só os dados do titular', async () => {
      assert.equal(linked.status, 'ready');
      assert.deepEqual(Object.keys(linked).sort(), ['ok', 'reference', 'status']);
      const bound = await workspace(aliceUser.id);
      assert.equal(bound.bank_required, true);
      assert.equal(bound.bank_store, store);
      assert.equal(bound.bank_profile, 'personal');
      const versions = async () => (await pool.query(`SELECT c.xmin::text AS connection, s.xmin::text AS snapshot
        FROM bank_connections c JOIN bank_snapshots s USING(reference) WHERE reference=$1`, [linked.reference])).rows;
      const beforeRead = await versions();
      assert.equal(beforeRead.length, 1);
      const active = await ok(banking());
      assert.deepEqual(active.options.slots, []);
      assert.equal(active.connections.length, 1);
      const [entry] = active.connections;
      assert.equal(entry.reference, linked.reference);
      assert.equal(entry.institution, institution);
      assert.equal(entry.accounts[0].balance, '125.40');
      assert.equal(entry.investments[0].balance, '300.00');
      assert.deepEqual(entry.transactions.map((movement: { description: string }) => movement.description),
        ['Movimento fictício 2', 'Movimento fictício 1']);
      assert.deepEqual(await workspace(aliceUser.id), bound);
      assert.deepEqual(await versions(), beforeRead);
      assert.deepEqual(await storage(), { ...empty, connections: 1, snapshots: 1 });
      const bobFresh = (await workspace(bobUser.id)).generation;
      await status(act(bobFresh, { action: 'sync', reference: linked.reference }, bob), 403);
      await status(act(bobFresh, { action: 'disconnect', reference: linked.reference }, bob), 403);
      const own = await ok(exported(alice));
      assert.equal(own.banking.connections[0].transactions[0].amount, '-25.30');
      assert.equal(own.banking.connections[0].reference, linked.reference);
      assert.ok(!JSON.stringify(own).includes(item));
      assert.doesNotMatch(JSON.stringify(own), /"token"|"password"|"itemId"|"secret"/);
      const peer = await ok(exported(bob));
      assert.deepEqual(peer.banking.connections, []);
      assert.ok(!JSON.stringify(peer).includes(linked.reference));
      assert.deepEqual(await providerCalls(), providerRead);
    });

    if (finpilotEnv('TEST_BROWSER') === 'true') await t.test('Contas pessoal no navegador desktop e móvel', async () => {
      const { chromium } = await import('playwright-core');
      const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge',
        args: ['--disable-background-networking'], headless: true });
      try {
        for (const width of [1360, 390]) {
          const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
          const external: string[] = [];
          const errors: string[] = [];
          try {
            await context.route('**/*', route => {
              const url = new URL(route.request().url());
              if (url.protocol.startsWith('http') && url.origin !== app) {
                external.push(url.origin);
                return route.abort();
              }
              return route.continue();
            });
            await context.addCookies(alice.split('; ').map(part => {
              const at = part.indexOf('=');
              return { name: part.slice(0, at), value: part.slice(at + 1), url: app };
            }));
            const page = await context.newPage();
            page.on('pageerror', error => errors.push(error.name));
            await page.goto(app + '/?mode=account');
            const nav = (name: string) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).first();
            await nav('Contas').waitFor();
            if (await nav('Agora não').isVisible()) await nav('Agora não').click();
            await nav('Contas').click();
            const panel = page.getByRole('region', { name: 'Minhas contas bancárias' });
            await panel.getByRole('heading', { name: institution }).waitFor();
            await panel.getByRole('button', { name: 'Sincronizar' }).waitFor();
            await panel.getByRole('button', { name: 'Desvincular localmente' }).waitFor();
            assert.equal(await panel.getByRole('link', { name: 'Gerenciar autorizações no Passport' }).getAttribute('href'),
              'https://passport.pluggy.ai/');
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
            await panel.screenshot({ path: path.join(evidence, `personal-${width}.png`) });
            assert.deepEqual(external, []);
            assert.deepEqual(errors, []);
          } finally { await context.close(); }
        }
      } finally { await browser.close(); }
    });

    await t.test('sincronização, desvinculação local, reconexão e revogação', async () => {
      await writeFile(scenario, 'updated');
      const sync = { action: 'sync', reference: linked.reference };
      assert.equal((await ok(act(generation, sync))).status, 'ready');
      assert.equal((await ok(banking())).connections[0].accounts[0].balance, '229.10');
      const afterSync = [...providerRead, ...providerRead];
      assert.deepEqual(await providerCalls(), afterSync);
      assert.equal((await ok(act(generation, { action: 'disconnect', reference: linked.reference }))).complete, true);
      assert.deepEqual(await storage(), empty);
      await status(act(generation, sync), 404);
      const disconnected = await ok(banking());
      assert.deepEqual(disconnected.connections, []);
      assert.deepEqual(disconnected.options.slots, [1]);
      assert.deepEqual(await providerCalls(), afterSync);
      const reconnected = await ok(act(generation, { ...connect, selection: disconnected.options.selection }));
      assert.equal(reconnected.status, 'ready');
      assert.notEqual(reconnected.reference, linked.reference);
      await writeFile(scenario, 'revoked');
      assert.equal((await ok(act(generation, { action: 'sync', reference: reconnected.reference }))).status, 'revoked');
      const [revoked] = (await ok(banking())).connections;
      assert.equal(revoked.status, 'revoked');
      assert.deepEqual(revoked.accounts, []);
      assert.deepEqual(revoked.transactions, []);
      assert.deepEqual(await storage(), { ...empty, connections: 1 });
      assert.deepEqual((await ok(exported(alice))).banking.connections[0].transactions, []);
      assert.deepEqual(await providerCalls(), [...afterSync, ...providerRead, 'auth', 'item']);
    });

    await t.test('exclusão de conta remove registros e revoga a sessão', async () => {
      await ok(erase(alice, generation, 'delete-account'));
      await status(banking(), 401);
      await status(act(generation, connect), 401);
      assert.deepEqual(await storage(), empty);
      assert.deepEqual(await ok(banking(bob)), { enabled: false, connections: [] });
      assert.equal((await ok(exported(bob))).registration.email, bobUser.email);
      assert.deepEqual(await providerCalls(), [...providerRead, ...providerRead, ...providerRead, 'auth', 'item']);
    });
    assert.equal(await readFile(networkLog, 'utf8'), '', 'Nenhuma tentativa externa é permitida');
    console.info('Evidência sintética em', path.relative(process.cwd(), evidence));
  } finally {
    await Promise.all(children.map(async child => {
      if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }));
  }
});
