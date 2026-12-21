import { spawn } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { access, lstat, mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import pg from 'pg';
import { createEmailAuth } from '../lib/auth-config.mjs';
import { migrateEmailAuth } from '../lib/auth-migration.mjs';
import { matchesPairingCode, pairingCode, pairingEmailSql, publishOwner } from '../lib/local-pairing.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const host = '127.0.0.1';
const pgBin = path.join(repo, 'node_modules', '@embedded-postgres', 'windows-x64', 'native', 'bin');
const windowsEnv = /^(PATH|PATHEXT|SYSTEMROOT|WINDIR|TEMP|TMP|USERPROFILE|APPDATA|LOCALAPPDATA|COMSPEC|LANG)$/i;
const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => windowsEnv.test(key)));
// The parent also opens migration connections and invokes embedded initdb.
for (const key of Object.keys(process.env)) {
  if (!windowsEnv.test(key)) delete process.env[key];
}
const hex = length => randomBytes(length).toString('hex');
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const fail = message => Object.assign(new Error(message), { display: true });
const present = file => access(file).then(() => true, error => {
  if (error.code === 'ENOENT') return false;
  throw error;
});

function launch(file, args, env = cleanEnv) {
  const child = spawn(file, args, { cwd: repo, env, windowsHide: true, stdio: 'ignore' });
  const finished = new Promise(resolve => {
    child.once('error', () => resolve(false));
    child.once('exit', code => resolve(code === 0));
  });
  return { child, finished };
}

async function run(file, args, env) {
  if (!await launch(file, args, env).finished) throw Error('subprocess');
}

async function lockAcl(folder, create, temporaryTest) {
  const command = [
    "$ErrorActionPreference = 'Stop'",
    '$p = $env:FINPILOT_ACL_PATH',
    '$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User',
    '$system = [Security.Principal.SecurityIdentifier]::new("S-1-5-18")',
    '$acl = Get-Acl -LiteralPath $p',
    'if ($env:FINPILOT_ACL_CREATE -eq "1") {',
    '  $acl = [Security.AccessControl.DirectorySecurity]::new()',
    '  $acl.SetOwner($sid)',
    '  $acl.SetAccessRuleProtection($true, $false)',
    '  foreach ($who in @($sid, $system)) {',
    '    $rule = [Security.AccessControl.FileSystemAccessRule]::new($who, "FullControl", "ContainerInherit,ObjectInherit", "None", "Allow")',
    '    $acl.AddAccessRule($rule)',
    '  }',
    '  Set-Acl -LiteralPath $p -AclObject $acl',
    '  $acl = Get-Acl -LiteralPath $p',
    '}',
    'if ($acl.GetOwner([Security.Principal.SecurityIdentifier]) -ne $sid) { exit 1 }',
    'if (!$acl.AreAccessRulesProtected -and $env:FINPILOT_ACL_TEST -ne "1") { exit 1 }',
    'foreach ($rule in $acl.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier])) {',
    '  $id = $rule.IdentityReference',
    '  if ($id -eq $sid -or $id -eq $system) { continue }',
    '  if ($env:FINPILOT_ACL_TEST -eq "1" -and $rule.IsInherited) {',
    '    if ($id.Value -eq "S-1-5-32-544" -or $id.Value -match "^S-1-15-2-\\d+-") { continue }',
    '    try { if ($id.Translate([Security.Principal.NTAccount]).Value -match "\\\\(?:[a-z0-9_-]*codex[a-z0-9_-]*|[a-z0-9_-]*sandbox[a-z0-9_-]*)$") { continue } } catch {}',
    '  }',
    '  exit 1',
    '}',
  ].join('\n');
  const encoded = Buffer.from(command, 'utf16le').toString('base64');
  await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
    ...cleanEnv, FINPILOT_ACL_PATH: folder, FINPILOT_ACL_CREATE: create ? '1' : '0',
    FINPILOT_ACL_TEST: temporaryTest ? '1' : '0',
  });
}

async function verifyPorts(ports) {
  for (const port of ports) {
    await new Promise((resolve, reject) => {
      const probe = createServer();
      probe.once('error', () => reject(fail('Porta local ocupada: ' + port)));
      probe.listen(port, host, () => probe.close(resolve));
    });
  }
}

async function waitHttp(url, status, service, stopping) {
  for (let attempt = 0; attempt < 100 && !stopping(); attempt++) {
    if (!service.child.pid || service.child.exitCode !== null || service.child.signalCode) break;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
      await response.body?.cancel();
      if (response.status === status) return;
    } catch { /* Local service still starting. */ }
    await delay(250);
  }
  if (!stopping()) throw Error('readiness');
}

async function stopChild({ child, finished }) {
  if (!child.pid || child.exitCode !== null || child.signalCode) return;
  await run('taskkill.exe', ['/PID', String(child.pid), '/T', '/F']).catch(() => {
    child.kill();
  });
  await finished;
}

async function provisionDatabase(admin, app, profile, ids, passwords) {
  const db = await admin.connect();
  try {
    await db.query('BEGIN');
    await db.query("SET LOCAL log_min_error_statement='panic'");
    const roles = await db.query("SELECT rolname FROM pg_roles WHERE rolname IN ('finpilot_app','finpilot_bank')");
    const existing = new Set(roles.rows.map(row => row.rolname));
    for (const [name, password] of Object.entries(passwords)) {
      if (!existing.has(name)) {
        // Role names are fixed, and validated passwords contain only hex.
        await db.query("CREATE ROLE " + name + " LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '" + password + "'");
      }
    }
    await db.query('GRANT USAGE, CREATE ON SCHEMA public TO finpilot_app; GRANT USAGE ON SCHEMA public TO finpilot_bank');
    await db.query('COMMIT');
    await app.query(await readFile(path.join(repo, 'db', 'azure-postgresql.sql'), 'utf8'));
    await migrateEmailAuth(app, createEmailAuth(app));

    await db.query('BEGIN');
    const { rows: [known] } = await db.query("SELECT to_regclass('public.bank_deployment') IS NOT NULL AS present");
    if (known.present) {
      const { rows: [deployment] } = await db.query('SELECT store_id, profile FROM bank_deployment WHERE singleton');
      if (deployment?.store_id !== ids.store || deployment.profile !== profile) {
        throw fail('A identidade do armazenamento diverge da instalação local.');
      }
    }
    await db.query(await readFile(path.join(repo, 'banking', 'schema.sql'), 'utf8'));
    if (!known.present) {
      await db.query('UPDATE bank_deployment SET profile=$1, store_id=$2 WHERE singleton', [profile, ids.store]);
    }
    await db.query('GRANT SELECT ON las_bank_access, bank_deployment TO finpilot_bank');
    await db.query('GRANT SELECT ON bank_deployment TO finpilot_app');
    await db.query('GRANT SELECT, INSERT, UPDATE, DELETE ON bank_connections, bank_snapshots, bank_permissions, bank_webhook_receipts TO finpilot_bank');
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    db.release();
  }
}

async function personalVars(folder) {
  const file = path.join(folder, 'personal.json');
  if (!await present(file)) return {};
  const config = JSON.parse(await readFile(file, 'utf8'));
  const items = typeof config.PLUGGY_PERSONAL_ITEMS === 'string'
    ? config.PLUGGY_PERSONAL_ITEMS.toLowerCase().split(',').map(item => item.trim()) : [];
  const valid = value => typeof value === 'string' && value.length > 0 && value === value.trim();
  if (!valid(config.PLUGGY_CLIENT_ID) || !valid(config.PLUGGY_CLIENT_SECRET)
    || items.length < 1 || items.length > 5 || !items.every(item => uuid.test(item))
    || new Set(items).size !== items.length
    || (config.PLUGGY_WEBHOOK_SECRET !== undefined
      && (!valid(config.PLUGGY_WEBHOOK_SECRET) || !/^whsec_[0-9a-fA-F]{64}$/.test(config.PLUGGY_WEBHOOK_SECRET)))) {
    throw fail('Confira os campos de personal.json conforme o guia.');
  }
  return {
    PLUGGY_CLIENT_ID: config.PLUGGY_CLIENT_ID,
    PLUGGY_CLIENT_SECRET: config.PLUGGY_CLIENT_SECRET,
    PLUGGY_PERSONAL_ITEMS: items.join(','),
    ...(config.PLUGGY_WEBHOOK_SECRET && { PLUGGY_WEBHOOK_SECRET: config.PLUGGY_WEBHOOK_SECRET }),
  };
}

async function bindOwner(app, ownerFile, ids, appOrigin) {
  if (!process.stdin.isTTY) throw fail('Execute a vinculação no terminal interativo do VS Code.');
  if (await present(ownerFile)) throw fail('Esta instalação pessoal já está vinculada.');
  let hide = false;
  const output = new Writable({
    write(chunk, encoding, callback) {
      if (hide) callback();
      else process.stdout.write(chunk, encoding, callback);
    },
  });
  const input = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 });
  const cancelled = new AbortController();
  input.once('close', () => cancelled.abort());
  try {
    const email = (await input.question('E-mail da conta local: ', { signal: cancelled.signal })).trim().toLowerCase();
    if (!email || email.length > 320) throw fail('E-mail inválido.');
    process.stdout.write('Código exibido em Contas (digitação oculta): ');
    hide = true;
    const code = (await input.question('', { signal: cancelled.signal })).trim();
    process.stdout.write('\n');
    const db = await app.connect();
    try {
      await db.query('BEGIN');
      const { rows } = await db.query(pairingEmailSql, [ids.store, email]);
      const verified = rows.filter(row => matchesPairingCode(code, pairingCode(ids.service, ids.store, appOrigin, row)));
      if (verified.length !== 1) throw fail('Vinculação recusada. Entre novamente na conta e gere outro código em Contas.');
      const subject = createHash('sha256').update(verified[0].owner_id).digest('hex');
      await publishOwner(ownerFile, subject);
      await db.query('COMMIT');
    } catch (error) {
      await db.query('ROLLBACK').catch(() => {});
      if (error.code === 'EEXIST') throw fail('Esta instalação pessoal já está vinculada.');
      throw error;
    } finally {
      db.release();
    }
    console.log('Conta local vinculada.');
  } finally {
    input.close();
  }
}

let stage = 'validar parâmetros';
const cleanup = [];
let stopping = false;
let wake;
const stopped = new Promise(resolve => { wake = resolve; });
function stop() {
  stopping = true;
  wake();
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

try {
  if (process.platform !== 'win32' || process.arch !== 'x64') throw fail('Use Windows x64.');
  const { values: options } = parseArgs({ args: process.argv.slice(2), options: {
    profile: { type: 'string', default: 'synthetic' },
    'app-port': { type: 'string' },
    'bank-port': { type: 'string' },
    'pg-port': { type: 'string' },
    setup: { type: 'boolean' },
    python: { type: 'string' },
    wheelhouse: { type: 'string' },
    'bind-owner': { type: 'boolean' },
    'services-only': { type: 'boolean' },
    'test-id': { type: 'string' },
  } });
  const profile = options.profile;
  const synthetic = profile === 'synthetic';
  if (!synthetic && profile !== 'personal') throw fail('Perfis aceitos: synthetic e personal.');
  if (options['test-id'] !== undefined && (!synthetic || !/^[a-z0-9-]{1,48}$/.test(options['test-id']))) {
    throw fail('--test-id aceita somente nome alfanumérico com hífen no perfil sintético.');
  }
  if (options['bind-owner'] && synthetic) throw fail('Vinculação disponível no perfil personal.');
  const ports = ['app-port', 'bank-port', 'pg-port'].map((name, i) => Number(options[name] ?? (synthetic ? [5174, 55522, 55523] : [5175, 55524, 55525])[i]));
  if (ports.some(port => !Number.isInteger(port) || port < 1024 || port > 65535) || new Set(ports).size !== 3) {
    throw fail('Informe três portas locais distintas entre 1024 e 65535.');
  }
  const [appPort, bankPort, pgPort] = ports;
  const appOrigin = 'http://' + host + ':' + appPort;
  const bankOrigin = 'http://' + host + ':' + bankPort;
  const useNext = !options.setup && !options['bind-owner'] && !options['services-only'];
  if (useNext) {
    if ((await readdir(repo)).some(name => /^\.env(?:$|\.(?:local|production(?:\.local)?))$/i.test(name))) {
      throw fail('O Next autoimporta arquivos .env de produção. Use um checkout sem esses arquivos.');
    }
    if (!await present(path.join(repo, '.next', 'BUILD_ID'))) throw fail('Execute o build descrito no guia primeiro.');
  }

  stage = 'proteger instalação local';
  const folder = options['test-id']
    ? path.join(process.env.TEMP, 'FinPilot-Test-' + options['test-id'])
    : path.join(process.env.LOCALAPPDATA, 'FinPilot-' + profile);
  const fresh = await mkdir(folder).then(() => true, error => {
    if (error.code === 'EEXIST') return false;
    throw error;
  });
  const stat = await lstat(folder);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw fail('A instalação precisa ser um diretório local comum.');
  await lockAcl(folder, fresh, Boolean(options['test-id']));
  if (options['test-id']) console.log('Instalação temporária. Use exclusivamente dados sintéticos e sem credenciais externas.');
  const lock = path.join(folder, 'running.lock');
  try { await writeFile(lock, String(process.pid), { flag: 'wx' }); }
  catch (error) {
    if (error.code === 'EEXIST') throw fail('A instalação está em uso. Consulte running.lock e o guia.');
    throw error;
  }
  cleanup.push(() => unlink(lock));
  const marker = path.join(folder, 'installation.json');
  if (fresh) await writeFile(marker, JSON.stringify({ version: 1, profile }), { flag: 'wx' });
  const installation = JSON.parse(await readFile(marker, 'utf8'));
  if (installation.version !== 1 || installation.profile !== profile) throw fail('Diretório local incompatível.');

  const venv = path.join(folder, 'venv');
  const python = path.join(venv, 'Scripts', 'python.exe');
  if (options.setup) {
    stage = 'preparar o venv';
    if (!await present(python)) {
      await run(options.python ?? 'py.exe', [...(options.python ? [] : ['-3.12']), '-m', 'venv', venv]);
    }
    await run(python, ['-I', '-m', 'pip', '--isolated', '--disable-pip-version-check', 'install',
      ...(options.wheelhouse ? ['--no-index', '--find-links', path.resolve(options.wheelhouse)] : []),
      '-r', path.join(repo, 'banking', 'requirements.txt')]);
    console.log('Ambiente Python preparado em ' + folder);
  } else {
    const bind = options['bind-owner'];
    if (!bind && !await present(python)) throw fail('Prepare o ambiente com --setup.');
    stage = 'verificar portas locais';
    await verifyPorts(bind ? [pgPort] : useNext ? ports : [bankPort, pgPort]);

    stage = 'inicializar o PostgreSQL gerenciado';
    const data = path.join(folder, 'postgres');
    const secrets = path.join(folder, 'secrets.json');
    if (!await present(secrets)) {
      if (await present(data)) throw fail('Armazenamento sem seus segredos originais. Restaure uma cópia consistente.');
      await writeFile(secrets, JSON.stringify({
        store: randomUUID(), postgres: hex(24), app: hex(24), bank: hex(24),
        auth: hex(32), service: hex(32), aes: randomBytes(32).toString('base64'),
      }), { flag: 'wx' });
    }
    const ids = JSON.parse(await readFile(secrets, 'utf8'));
    if (!uuid.test(ids.store) || ![ids.postgres, ids.app, ids.bank].every(value => /^[0-9a-f]{48}$/.test(value))
      || ![ids.auth, ids.service].every(value => /^[0-9a-f]{64}$/.test(value))
      || !/^[A-Za-z0-9+/]{43}=$/.test(ids.aes)) throw fail('O arquivo de segredos local está inválido.');
    if (!await present(path.join(data, 'PG_VERSION'))) {
      if (await present(data)) throw fail('O PostgreSQL local tem inicialização incompleta. Preserve este diretório para diagnóstico.');
      const passwordFile = path.join(folder, 'initdb-' + randomUUID());
      await writeFile(passwordFile, ids.postgres + '\n', { flag: 'wx' });
      try {
        await run(path.join(pgBin, 'initdb.exe'), ['-D', data, '-U', 'postgres', '--auth=scram-sha-256',
          '--encoding=UTF8', '--no-locale', '--pwfile=' + passwordFile]);
      } finally { await unlink(passwordFile); }
    }

    const ctl = path.join(pgBin, 'pg_ctl.exe');
    if (await launch(ctl, ['status', '-D', data]).finished) {
      throw fail('O PostgreSQL da instalação já está em execução. Consulte o guia.');
    }
    await run(ctl, ['start', '-D', data, '-o', '-h ' + host + ' -p ' + pgPort, '-w', '-t', '30']);
    cleanup.push(() => run(ctl, ['stop', '-D', data, '-m', 'fast', '-w', '-t', '30']));
    const conn = (role, password) => 'postgresql://' + role + ':' + password + '@' + host + ':' + pgPort + '/postgres';
    const appDsn = conn('finpilot_app', ids.app);
    const opts = connectionString => ({ connectionString, ssl: false, connectionTimeoutMillis: 4000 });
    const admin = new pg.Pool(opts(conn('postgres', ids.postgres)));
    const app = new pg.Pool(opts(appDsn));
    const authEnv = {
      AZURE_AUTH_MODE: 'email', BETTER_AUTH_URL: appOrigin, BETTER_AUTH_SECRET: ids.auth,
      LAS_EMAIL_FLOWS: 'false', LAS_REQUIRE_VERIFIED_EMAIL: 'false',
    };
    Object.assign(process.env, authEnv);
    const ownerFile = path.join(folder, 'owner.sha256');
    let pinned = '';
    let pinnedExists = false;
    let ownerExists = false;
    stage = 'migrar banco e autenticação';
    try {
      await provisionDatabase(admin, app, profile, ids, { finpilot_app: ids.app, finpilot_bank: ids.bank });
      if (bind) {
        stage = 'vincular conta local';
        await bindOwner(app, ownerFile, ids, appOrigin);
      } else if (!synthetic && await present(ownerFile)) {
        pinnedExists = true;
        pinned = (await readFile(ownerFile, 'utf8')).trim();
        if (!/^[0-9a-f]{64}$/.test(pinned)) throw fail('O vínculo pessoal local está inválido.');
        const result = await app.query(
          `SELECT 1 FROM "user" WHERE encode(sha256(convert_to('email:' || id, 'UTF8')), 'hex')=$1 LIMIT 1`, [pinned]);
        ownerExists = result.rowCount === 1;
        if (!ownerExists) console.log('Conta pessoal excluída. Recursos manuais continuam disponíveis.');
      }
    } finally { await Promise.all([app.end(), admin.end()]); }

    if (!bind && !stopping) {
      stage = 'configurar serviços locais';
      const provider = ownerExists ? await personalVars(folder) : {};
      const shared = {
        ...cleanEnv, LAS_BANK_PROFILE: profile, LAS_BANK_STORE_ID: ids.store,
        LAS_BANK_PERSONAL_OWNER: pinned, LAS_BANK_SERVICE_SECRET: ids.service,
      };
      stage = 'iniciar FastAPI';
      const bank = launch(python, ['-B', '-m', 'uvicorn', 'banking.service:app', '--host', host,
        '--port', String(bankPort), '--no-access-log'], {
        ...shared, ...provider, BANK_AES_KEY: ids.aes, BANK_DATABASE_URL: conn('finpilot_bank', ids.bank),
        PYTHONNOUSERSITE: '1',
      });
      cleanup.push(() => stopChild(bank));
      await waitHttp(bankOrigin + '/accounts', 403, bank, () => stopping);
      const services = [bank];
      if (useNext && !stopping) {
        stage = 'iniciar Next';
        const next = launch(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--hostname', host,
          '--port', String(appPort)], {
          ...shared, ...authEnv, AZURE_POSTGRES_CONNECTION_STRING: appDsn, AZURE_POSTGRES_SSL: 'false',
          ...(synthetic && { LAS_SYNTHETIC_DATABASE_URL: appDsn }),
          ...(!synthetic && !pinnedExists && { LAS_BANK_PAIRING: '1' }),
          LAS_BANK_SERVICE_URL: bankOrigin, NEXT_TELEMETRY_DISABLED: '1',
          AI_ENABLED: 'false', IMPORT_AI_ENABLED: 'false', DOCUMENT_VISION_ENABLED: 'false',
        });
        services.push(next);
        cleanup.push(() => stopChild(next));
        await waitHttp(appOrigin + '/api/health', 200, next, () => stopping);
        if (!stopping) console.log('FinPilot ' + profile + ' pronto em ' + appOrigin);
      } else if (!stopping) console.log('Serviços ' + profile + ' prontos em ' + bankOrigin);
      if (await Promise.race([stopped, ...services.map(service => service.finished.then(() => true))])) {
        stage = 'manter serviços ativos';
        throw Error('service exited');
      }
    }
  }
} catch (error) {
  console.error(error?.display ? error.message : 'Falha ao ' + stage + '. Consulte o guia e confira as dependências e as portas locais.');
  process.exitCode = 1;
} finally {
  let safeToUnlock = true;
  const unlock = cleanup.shift();
  for (const release of cleanup.reverse()) {
    try { await release(); }
    catch {
      safeToUnlock = false;
      console.error('Encerramento incompleto. Consulte a seção de recuperação do guia.');
      process.exitCode = 1;
    }
  }
  if (safeToUnlock && unlock) {
    try { await unlock(); }
    catch {
      console.error('Não foi possível liberar o marcador local. Consulte a recuperação no guia.');
      process.exitCode = 1;
    }
  }
  process.off('SIGINT', stop);
  process.off('SIGTERM', stop);
}
