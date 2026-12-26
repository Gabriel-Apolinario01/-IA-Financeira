import { execFileSync, spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { access, lstat, mkdir, readFile, readdir, realpath, unlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import pg from 'pg';
import { validPersonalLabels } from '../lib/personal-labels.mjs';
import { createEmailAuth } from '../lib/auth-config.mjs';
import { migrateEmailAuth } from '../lib/auth-migration.mjs';
import { installationUnused, pairingCode, pairingTargetSql, pairingWindowMinutes, preparePairingLock, rememberPairing, startPairingSupervisor } from '../lib/local-pairing.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const host = '127.0.0.1';
const postgresBin = path.join(repo, 'node_modules', '@embedded-postgres', 'windows-x64', 'native', 'bin');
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

function launch(file, args, env = cleanEnv, ipc = false) {
  const stdio = ipc ? ['ignore', 'ignore', 'ignore', 'ipc'] : 'ignore';
  const child = spawn(file, args, { cwd: repo, env, windowsHide: true, stdio });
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
  await run(path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
    ...cleanEnv, FINPILOT_ACL_PATH: folder, FINPILOT_ACL_CREATE: create ? '1' : '0',
    FINPILOT_ACL_TEST: temporaryTest ? '1' : '0',
  });
}

// initdb embeds its installation path in bootstrap SQL using the Windows code page.
// Use an existing ASCII alias only if Windows resolves it to the very same directory.
async function postgresDirectory(directory) {
  if (/^[\x20-\x7e]+$/.test(directory)) return directory;
  const executable = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const command = [
    "$ErrorActionPreference = 'Stop'",
    '[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)',
    '[Console]::Write((New-Object -ComObject Scripting.FileSystemObject).GetFolder($env:FINPILOT_PG_DIRECTORY).ShortPath)',
  ].join('; ');
  const alias = execFileSync(executable, ['-NoProfile', '-NonInteractive', '-Command', command], {
    env: { ...cleanEnv, FINPILOT_PG_DIRECTORY: directory }, windowsHide: true,
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 10000,
  });
  if (!path.isAbsolute(alias) || !/^[\x20-\x7e]+$/.test(alias) || await realpath(alias) !== await realpath(directory)) {
    throw fail('O PostgreSQL precisa de um caminho local sem acentos. Consulte o guia. Preserve os dados existentes.');
  }
  return alias;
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
  const labels = config.PLUGGY_PERSONAL_LABELS;
  if (!validPersonalLabels(config, items.length)) {
    throw fail('Use um apelido diferente por item em PLUGGY_PERSONAL_LABELS, sem identificadores ou credenciais e com até 40 caracteres.');
  }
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
    ...(labels && { PLUGGY_PERSONAL_LABELS: JSON.stringify(labels) }),
    ...(config.PLUGGY_WEBHOOK_SECRET && { PLUGGY_WEBHOOK_SECRET: config.PLUGGY_WEBHOOK_SECRET }),
  };
}

const restoreMessage = 'O perfil já teve vínculo, configuração ou dados bancários. Restaure a instalação original completa, incluindo owner.sha256.';

async function bindOwner(app, admin, ownerFile, store, appOrigin, startNext) {
  if (!await installationUnused(admin, ownerFile)) throw fail(restoreMessage);
  const input = createInterface({ input: process.stdin, output: process.stdout, terminal: true, historySize: 0 });
  const cancelled = new AbortController();
  input.once('close', () => cancelled.abort());
  input.once('SIGINT', stop);
  stopped.then(() => cancelled.abort());
  const question = prompt => input.question(prompt, { signal: cancelled.signal });
  let target;
  try {
    const email = (await question('E-mail da conta local existente: ')).trim().toLowerCase();
    if (!email || email.length > 254 || /[\p{C}\p{Z}]/u.test(email)) throw fail('E-mail inválido.');
    const { rows } = await app.query(pairingTargetSql, [store, email]);
    if (rows.length !== 1) throw fail('Conta indisponível. Entre primeiro no FinPilot em modo comum e abra seu espaço.');
    target = rows[0];
    if (await question('Vínculo único e permanente com ' + email + '. Digite VINCULAR para continuar: ') !== 'VINCULAR') {
      throw fail('Vinculação cancelada.');
    }
  } finally {
    input.close();
  }
  if (stopping) return;
  const next = startNext({ FINPILOT_BANK_PROFILE: 'personal', FINPILOT_BANK_STORE_ID: store,
    FINPILOT_BANK_PERSONAL_OWNER: '', FINPILOT_BANK_PAIRING: '1' }, true);
  await waitHttp(appOrigin + '/api/health', 200, next, () => stopping);
  await waitHttp(appOrigin + '/admin/vincular', 200, next, () => stopping);
  if (stopping) return;
  const code = pairingCode();
  const expiresAt = Date.now() + pairingWindowMinutes * 60_000;
  const supervisor = startPairingSupervisor(next.child, { app, admin, ownerFile, store, origin: appOrigin, target, code, expiresAt });
  stopped.then(() => supervisor.close());
  process.stdout.write('Abra ' + appOrigin + '/admin/vincular e entre na conta escolhida.\n'
    + 'Digite este código somente no assistente local. Ele vale por ' + pairingWindowMinutes + ' minutos ou 5 tentativas.\n'
    + code + '\n');
  const result = await supervisor.finished;
  if (result === 'linked') {
    console.log('Conta local vinculada. Após o encerramento, execute node scripts/finpilot-local.mjs --profile personal');
  } else if (!stopping) {
    console.error(result === 'expired' ? 'Prazo encerrado ou sessão inválida.'
      : result === 'restore' ? restoreMessage
      : result === 'locked' ? 'Limite de tentativas atingido.' : 'Falha na vinculação. Confira o arquivo owner.sha256 antes de reiniciar.');
    process.exitCode = 1;
  }
  // Let Next deliver the final response before releasing the port and the installation lock.
  if (!stopping) await Promise.race([delay(3000), stopped]);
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
  if (options['bind-owner'] && (options.setup || options['services-only'] || !process.stdin.isTTY || !process.stdout.isTTY)) {
    throw fail('Use --bind-owner sozinho com --profile personal em um terminal interativo.');
  }
  const ports = ['app-port', 'bank-port', 'pg-port'].map((name, i) => Number(options[name] ?? (synthetic ? [5174, 55522, 55523] : [5175, 55524, 55525])[i]));
  if (ports.some(port => !Number.isInteger(port) || port < 1024 || port > 65535) || new Set(ports).size !== 3) {
    throw fail('Informe três portas locais distintas entre 1024 e 65535.');
  }
  const [appPort, bankPort, pgPort] = ports;
  const appOrigin = 'http://' + host + ':' + appPort;
  const bankOrigin = 'http://' + host + ':' + bankPort;
  const useNext = !options.setup && !options['services-only'];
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
  if (options['bind-owner'] && !await present(folder)) throw fail('Crie primeiro sua conta em modo comum.');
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
    await verifyPorts(bind ? [appPort, pgPort] : useNext ? ports : [bankPort, pgPort]);

    stage = 'verificar os caminhos locais do PostgreSQL';
    const pgBin = await postgresDirectory(postgresBin);
    const pgFolder = await postgresDirectory(folder);
    stage = 'inicializar o PostgreSQL gerenciado';
    const data = path.join(pgFolder, 'postgres');
    const secrets = path.join(folder, 'secrets.json');
    const ownerFile = path.join(folder, 'owner.sha256');
    if (bind) {
      if (await present(ownerFile)) throw fail('Esta instalação pessoal já está vinculada.');
      if (await present(path.join(folder, 'personal.json'))) throw fail(restoreMessage);
      if (!await present(secrets) || !await present(path.join(data, 'PG_VERSION'))) {
        throw fail('Perfil incompleto. Restaure a instalação ou conclua o primeiro acesso em modo comum.');
      }
    }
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
      const passwordFile = path.join(pgFolder, 'initdb-' + randomUUID());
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
      FINPILOT_EMAIL_FLOWS: 'false', FINPILOT_REQUIRE_VERIFIED_EMAIL: 'false',
    };
    Object.assign(process.env, authEnv);
    let pinned = '';
    function startNext(extra, ipc = false) {
      const next = launch(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--hostname', host,
        '--port', String(appPort)], {
        ...cleanEnv, ...authEnv, AZURE_POSTGRES_CONNECTION_STRING: appDsn, AZURE_POSTGRES_SSL: 'false',
        NEXT_TELEMETRY_DISABLED: '1', AI_ENABLED: 'false', IMPORT_AI_ENABLED: 'false',
        DOCUMENT_VISION_ENABLED: 'false', ...extra,
      }, ipc);
      cleanup.push(() => stopChild(next));
      return next;
    }
    let ownerExists = false;
    stage = 'migrar banco e autenticação';
    try {
      await provisionDatabase(admin, app, profile, ids, { finpilot_app: ids.app, finpilot_bank: ids.bank });
      if (!synthetic) await preparePairingLock(admin);
      if (bind && !stopping) {
        stage = 'vincular conta local';
        await bindOwner(app, admin, ownerFile, ids.store, appOrigin, startNext);
      } else if (!synthetic && await present(ownerFile)) {
        pinned = (await readFile(ownerFile, 'utf8')).trim();
        if (!/^[0-9a-f]{64}$/.test(pinned)) throw fail('O vínculo pessoal local está inválido.');
        await rememberPairing(admin);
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
        ...cleanEnv, FINPILOT_BANK_PROFILE: profile, FINPILOT_BANK_STORE_ID: ids.store,
        FINPILOT_BANK_PERSONAL_OWNER: pinned, FINPILOT_BANK_SERVICE_SECRET: ids.service,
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
        const next = startNext({
          ...shared, FINPILOT_BANK_SERVICE_URL: bankOrigin,
          ...(synthetic && { FINPILOT_SYNTHETIC_DATABASE_URL: appDsn }),
        });
        services.push(next);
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
