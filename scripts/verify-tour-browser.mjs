// Local-only end-to-end checks. Creates a disposable database and synthetic accounts;
// never uses a production URL or external AI. Run: node scripts/verify-tour-browser.mjs
import { fixtureEnv } from '../tests/fixture-env.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import { chromium } from 'playwright-core';
import { PDFDocument } from 'pdf-lib';

const nextMode = process.argv.includes('--production') ? 'production' : 'development';
const dotenv = new Set(['.env', '.env.local', '.env.' + nextMode, '.env.' + nextMode + '.local']);
assert.ok(!(await readdir('.')).some(name => dotenv.has(name.toLowerCase())), 'O ensaio exige um workspace sem dotenv carregado pelo Next.');
const output = path.resolve(process.argv.includes('--ui02') ? 'outputs/ui02/tour' : 'outputs/tour');
await mkdir(output, { recursive: true });
const port = 5190;
const base = `http://127.0.0.1:${port}`;
const password = randomBytes(24).toString('hex');
const databaseDir = path.resolve('.test-data', `tour-${randomUUID()}`);
const cluster = new EmbeddedPostgres({ databaseDir, port: 55449, user: 'postgres', password,
  persistent: true, authMethod: 'scram-sha-256', postgresFlags: ['-h', '127.0.0.1'],
  autoRehydrateSymlinks: true, onLog: () => {}, onError: () => {} });
const env = { ...fixtureEnv(), AZURE_AUTH_MODE: 'email', AZURE_POSTGRES_SSL: 'false',
  AZURE_POSTGRES_CONNECTION_STRING: `postgresql://postgres:${password}@127.0.0.1:55449/postgres`,
  BETTER_AUTH_SECRET: randomBytes(32).toString('hex'), BETTER_AUTH_URL: base,
  NEXT_TELEMETRY_DISABLED: '1', FINPILOT_BANK_STORAGE: 'never-provisioned', FINPILOT_EMAIL_FLOWS: 'false',
  FINPILOT_REQUIRE_VERIFIED_EMAIL: 'false', FINPILOT_BANK_SERVICE_URL: '', FINPILOT_BANK_PROFILE: '',
  AI_ENABLED: 'false', GROQ_API_KEY: '', OPENAI_API_KEY: '', DOCUMENT_VISION_ENABLED: 'false' };
const result = [];
let server, browser, started = false;
let logs = '';
const run = (args) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, args, { env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', d => { logs += d; }); child.stderr.on('data', d => { logs += d; });
  child.on('error', reject); child.on('exit', code => code === 0 ? resolve() : reject(Error(`Command failed: ${args[0]}`)));
});
try {
  await cluster.initialise(); await cluster.start(); started = true;
  await run(['scripts/prepare-azure-db.mjs']);
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', ...(process.argv.includes('--production') ? ['start'] : ['dev', '--webpack']), '--hostname', '127.0.0.1', '--port', String(port)], { env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error('Server did not start')), 60000);
    server.stdout.on('data', d => { logs += d; if (d.toString().includes('Ready')) { clearTimeout(timeout); resolve(); } });
    server.stderr.on('data', d => { logs += d; });
    server.on('error', reject); server.on('exit', c => { clearTimeout(timeout); reject(Error('Server exited '+c)); });
  });
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome', headless: true, args: ['--no-proxy-server'] });
  const pdf = await PDFDocument.create();
  pdf.addPage([560,350]).drawText('Cupom fiscal\nEstabelecimento: Mercado Exemplo\nValor pago R$ 20,00\nPago em 19/11/2026', { x: 30, y: 280 });
  const receipt = Buffer.from(await pdf.save());
  for (const [device, width, height] of [['desktop',1440,1000],['mobile',390,844]]) {
    for (const mode of ['demo','account']) {
      console.log(`Checking ${device}/${mode}`);
      const theme = device === 'desktop' ? 'light' : 'dark';
      const context = await browser.newContext({ viewport: { width,height }, locale: 'pt-BR', reducedMotion: 'reduce',
        colorScheme: theme === 'dark' ? 'light' : 'dark' });
      const page = await context.newPage(); page.setDefaultTimeout(15000);
      const errors = [], mutations = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('request', r => {
        if (r.method() !== 'GET' && /\/api\/(command|chat|diagnosis|document|import-classification|account|bank|auth)/.test(r.url())) mutations.push(new URL(r.url()).pathname);
      });
      const snap = async name => page.screenshot({ path: path.join(output, `${device}-${mode}-${name}.png`), animations: 'disabled' });
      const button = name => page.getByRole('button', { name, exact: true });
      const pop = page.locator('.driver-popover');
      const open = async name => { await button('Precisa de uma mão?').click(); await page.getByRole('group', { name: 'Opções de ajuda' }).getByRole('button', { name, exact: true }).click(); };
      const title = async text => { await page.locator('.driver-popover-title').filter({ hasText: text }).waitFor(); };
      const next = async () => page.locator('.driver-popover-next-btn').click();
      const inViewport = async () => {
        const box = await pop.boundingBox(); assert.ok(box, 'popover visible');
        const viewport = page.viewportSize();
        assert.ok(box.x >= -1 && box.y >= -1 && box.x + box.width <= viewport.width + 1 && box.y + box.height <= viewport.height + 1, JSON.stringify({ box, viewport }));
      };
      const state = async () => mode === 'account' ? (await context.request.get(base+'/api/state')).json() : page.evaluate(() => localStorage.getItem('ia-financeira:demo:v1'));
      try {
        if (mode === 'account') {
          const response = await context.request.post(base+'/api/auth/sign-up/email', { headers: { origin: base }, data: { name: 'Pessoa fictícia', email: `tour-${randomUUID()}@example.test`, password: 'Test-only-passphrase-42!' } });
          assert.equal(response.status(), 200);
        }
        await page.goto(`${base}/?mode=${mode}`, { waitUntil: 'networkidle', timeout: 60000 });
        await button('Precisa de uma mão?').waitFor();
        await page.getByRole('combobox', { name: 'Tema', exact: true }).selectOption(theme);
        assert.equal(await pop.count(), 0);
        assert.equal(await page.locator('.tour-invite').count(), 0);
        await snap('ajuda-sob-demanda');
        await page.reload({ waitUntil: 'networkidle' });
        await button('Precisa de uma mão?').waitFor();
        assert.equal(await pop.count(), 0);
        const initial = await state();
        await button('Precisa de uma mão?').focus();
        await page.keyboard.press('Enter');
        await page.keyboard.press('Tab');
        assert.equal(await button('Fazer tour pelo site').evaluate(el => el === document.activeElement), true);
        await page.keyboard.press('Enter');
        await title('Um passo de cada vez'); await inViewport();
        assert.equal(await pop.getAttribute('aria-modal'), 'true');
        assert.deepEqual(await pop.evaluate(el => {
          const shell = getComputedStyle(document.querySelector('.fp-shell'));
          const modal = getComputedStyle(el);
          return [modal.colorScheme === shell.colorScheme, modal.color === shell.color];
        }), [true, true], 'popover follows the explicit workspace theme');
        await snap('inicio'); await next(); await title('Entenda o resultado'); await inViewport();
        await page.locator('.driver-popover-prev-btn').click(); await title('Um passo de cada vez');
        await next(); await next(); await title('Organize seus lançamentos');
        // The spotlight follows the visible navigation after a viewport change.
        if (device === 'desktop') {
          await page.setViewportSize({ width: 390, height: 844 });
          await page.waitForFunction(() => document.querySelector('.fp-dock [data-tour="nav-transactions"]')?.classList.contains('driver-active-element'));
          await inViewport();
          await page.setViewportSize({ width,height });
          await page.waitForFunction(() => document.querySelector('.fp-sidebar [data-tour="nav-transactions"]')?.classList.contains('driver-active-element'));
        }
        const remaining = [
          ['Adicione um lançamento', '[data-tour="add-transaction"]'],
          ['Extrato, foto ou PDF', '[data-tour="document-entry"]'],
          ['Encontre e confira', '[data-tour="transaction-records"]'],
          ['Contas bancárias', '[data-tour="page-accounts"]'],
          ['Explore possibilidades', '[data-tour="nav-savings"]'],
          ['Dê um nome', '[data-tour="nav-goals"]'],
          ['Conheça os recursos educativos', '[data-tour="learn-guides"]'],
          ['Aprender e conversar', '[data-tour="nav-assistant"]'],
          ['Seu chat financeiro', `[data-tour="${mode === 'account' ? 'chat-question' : 'financial-chat'}"]`],
          ...(mode === 'account' ? [['Segurança da conta', '#fp-access h2']] : []),
          ['Configurações do seu espaço', '[data-tour="page-settings"]'],
          ['Privacidade e dados', '#fp-privacy h2'],
          ['Pronto para explorar'],
        ];
        for (const [heading, selector] of remaining) {
          await next(); await title(heading); await inViewport();
          if (selector) await page.locator(selector).and(page.locator('.driver-active-element')).waitFor();
          if (['Extrato, foto ou PDF','Seu chat financeiro'].includes(heading)) await snap(heading.startsWith('Extrato') ? 'upload' : 'chat');
          if (['Contas bancárias', 'Privacidade e dados'].includes(heading)) await snap(heading.startsWith('Contas') ? 'contas' : 'privacidade');
          if (heading === 'Seu chat financeiro') assert.equal(await page.locator('.financial-chat input[type="checkbox"]:checked').count(), 0);
        }
        await button('Rever tour').focus(); await page.keyboard.press('Enter'); await title('Um passo de cada vez');
        await page.keyboard.press('Escape'); await pop.waitFor({ state: 'hidden' });
        assert.equal(await button('Precisa de uma mão?').evaluate(el => el === document.activeElement), true);
        await open('Fazer tour pelo site'); await title('Um passo de cada vez');
        await page.keyboard.press('Tab'); assert.ok(await pop.evaluate(el => el.contains(document.activeElement)), 'keyboard focus stays in tour');
        await page.keyboard.press('ArrowRight'); await title('Entenda o resultado');
        await page.keyboard.press('ArrowLeft'); await title('Um passo de cada vez');
        await button('Pular tour').focus(); await page.keyboard.press('Enter');
        await pop.waitFor({ state: 'hidden' });
        // Reopen from a different view and finish through the explicit final button.
        await open('Fazer tour pelo site');
        const total = remaining.length + 3;
        for (let step = 2; step <= total; step++) {
          await next();
          await page.waitForFunction(progress => document.querySelector('.driver-popover-progress-text')?.textContent === progress, `${step} de ${total}`);
        }
        await next(); await pop.waitFor({ state: 'hidden' });
        assert.equal(await page.evaluate(() => localStorage.getItem('ia-financeira:onboarding-tour:v1')), 'completed');
        await page.reload({ waitUntil: 'networkidle' });
        await button('Precisa de uma mão?').waitFor();
        assert.equal(await pop.count(), 0, 'the completed tour does not reopen on reload');
        await page.locator('[data-tour="nav-transactions"]:visible').click();
        await button('Importar').click();
        await button('Como importar e revisar um documento?').click(); await title('Como importar'); await inViewport();
        await next(); await title('Continue quando'); await next(); await pop.waitFor({ state: 'hidden' });
        if (mode === 'account') {
          await page.getByLabel('Extrato, foto ou PDF',{ exact: true }).setInputFiles({ name: 'ficticio.pdf', mimeType: 'application/pdf', buffer: receipt });
          await page.locator('[data-tour="document-extract"]').waitFor();
          await button('Como importar e revisar um documento?').click(); await title('Como importar'); await next(); await title('Peça a leitura'); await inViewport(); await next();
          await pop.waitFor({ state: 'hidden' });
          // Only this explicit test action extracts. The tour itself must send nothing.
          assert.deepEqual(mutations, []);
          const extraction = page.waitForResponse(r => r.url() === base+'/api/document');
          await button('Extrair dados').click(); assert.equal((await extraction).status(),200);
          await page.locator('[data-tour="document-fields"]').first().waitFor(); mutations.length = 0;
          const draftBefore = await page.locator('.document-panel').evaluate(el => Array.from(el.querySelectorAll('input,select')).map(i=>[i.value,i.checked]));
          await button('Como importar e revisar um documento?').click();
          for (const heading of ['Peça a leitura','Confira cada campo','Escolha os lançamentos','Confirme quando']) { await next(); await title(heading); await inViewport(); if (heading === 'Confira cada campo') await snap('revisao'); }
          await next(); await pop.waitFor({ state:'hidden' });
          assert.deepEqual(await page.locator('.document-panel').evaluate(el=>Array.from(el.querySelectorAll('input,select')).map(i=>[i.value,i.checked])), draftBefore);
          await open('Fazer tour pelo site');
          await page.getByRole('status').filter({ hasText: 'Conclua a revisão' }).waitFor(); assert.equal(await pop.count(),0);
        }
        assert.deepEqual(await state(), initial, 'No financial records or preferences changed');
        assert.deepEqual(mutations, [], 'No mutation / AI requests from tours'); assert.deepEqual(errors, []);
        await open('Ver guias educativos'); await page.locator('.education-grid').waitFor();
        for (const area of ['overview','savings','goals','learn','accounts','assistant','settings']) {
          const destination = page.locator(`button[data-tour="nav-${area}"]:visible`);
          if (!(await destination.count())) await button('Abrir menu').click();
          await destination.first().click();
          await open('Ajuda desta tela'); await pop.waitFor(); await inViewport();
          await page.keyboard.press('Escape'); await pop.waitFor({state:'hidden'});
        }
        assert.deepEqual(await state(), initial); assert.deepEqual(mutations, []);
        result.push({ device, mode, status:'passed' });
      } catch (error) { console.error(error); await snap('failure'); throw error; }
      finally { await context.close(); }
    }
  }
  const restricted = await browser.newContext({ viewport: {width:320,height:568} });
  await restricted.addInitScript(() => {
    const get = Storage.prototype.getItem, set = Storage.prototype.setItem;
    Storage.prototype.getItem = function(key) { if (key === 'ia-financeira:onboarding-tour:v1') throw new DOMException('Unavailable','SecurityError'); return get.call(this,key); };
    Storage.prototype.setItem = function(key,value) { if (key === 'ia-financeira:onboarding-tour:v1') throw new DOMException('Unavailable','SecurityError'); return set.call(this,key,value); };
  });
  const small = await restricted.newPage();
  await small.goto(base+'/?mode=demo',{waitUntil:'networkidle'});
  await small.getByRole('button',{name:'Precisa de uma mão?',exact:true}).click();
  await small.getByRole('button',{name:'Fazer tour pelo site',exact:true}).click();
  await small.locator('.driver-popover').waitFor();
  await small.locator('.driver-popover-next-btn').click();
  await small.locator('.driver-popover-title').filter({hasText:'Entenda o resultado'}).waitFor();
  const bounds = await small.locator('.driver-popover').boundingBox();
  assert.ok(bounds && bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= 321 && bounds.y + bounds.height <= 569);
  await small.keyboard.press('Escape'); await small.locator('.driver-popover').waitFor({state:'hidden'});
  await restricted.close();
  result.push({device:'small-mobile',mode:'demo',storage:'unavailable',status:'passed'});
  await writeFile(path.join(output,'results.json'), JSON.stringify(result,null,2));
  console.log(JSON.stringify(result));
} finally {
  await browser?.close();
  if (server && server.exitCode === null) {
    if (process.platform === 'win32') await new Promise(resolve => spawn('taskkill', ['/PID', String(server.pid), '/T', '/F'], { windowsHide:true, stdio:'ignore' }).once('exit',resolve));
    else server.kill('SIGTERM');
  }
  server?.stdout?.destroy(); server?.stderr?.destroy(); server?.unref();
  if (started) {
    if (process.platform === 'win32') {
      // Native PostgreSQL shutdown also works in Windows sandboxes that cannot
      // enumerate processes for taskkill. This cluster belongs only to this run.
      await run(['scripts/stop-tour-postgres.mjs', databaseDir]);
      cluster.process?.stdin?.destroy(); cluster.process?.stdout?.destroy(); cluster.process?.stderr?.destroy(); cluster.process?.unref();
      cluster.process = undefined;
    } else await cluster.stop();
  }
  await writeFile(path.join(output,'server.log'),logs);
}
