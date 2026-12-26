import { finpilotEnv } from '../lib/finpilot-env.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, writeSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const quick = ['lint', 'typecheck', 'test'];
const steps = {
  lint: ['run', 'lint'],
  typecheck: ['run', 'typecheck'],
  test: ['test'],
  'test:integration': ['run', 'test:integration'],
  build: ['run', 'build'],
  'audit:prod': ['audit', '--omit=dev', '--audit-level=high'],
  audit: ['audit', '--audit-level=high'],
};
const profiles = {
  quick,
  full: [...quick, 'test:integration', 'build'],
  security: ['audit:prod', 'audit'],
};

const name = process.argv[2];
const checks = Object.hasOwn(profiles, name) ? profiles[name] : Object.hasOwn(steps, name) ? [name] : null;
const limit = Number(finpilotEnv('VALIDATION_TIMEOUT_MS') ?? 300_000);
if (!checks || process.argv.length !== 3 || !Number.isSafeInteger(limit) || limit < 1 || limit > 2_147_483_647) {
  console.error('Uso: node scripts/validate.mjs <quick|full|security|' + Object.keys(steps).join('|') + '>');
  console.error('FINPILOT_VALIDATION_TIMEOUT_MS deve ser um inteiro positivo de até 2147483647.');
  process.exit(2);
}

const windows = process.platform === 'win32';
const npm = process.env.npm_execpath;
const stamp = new Date().toISOString().replace(/[:.]/g, '-') + '-' + process.pid;
const logs = path.join(root, 'outputs', 'validation', stamp);
const databases = path.join(root, '.test-data', 'validation-' + stamp);
mkdirSync(logs, { recursive: true, mode: 0o700 });

// The existing checks use synthetic fixtures. Keep app, cloud and npm token variables out of their environment.
const allowed = /^(path|pathext|systemroot|windir|comspec|temp|tmp|tmpdir|home|userprofile|appdata|localappdata|programfiles(?:\(x86\))?|systemdrive|lang|lc_.*|test_postgres_port)$/i;
const env = {
  ...Object.fromEntries(Object.entries(process.env).filter(([key]) => allowed.test(key))),
  CI: 'true',
  NEXT_TELEMETRY_DISABLED: '1',
  FINPILOT_VALIDATION_PG_ROOT: databases,
  npm_config_cache: path.join(logs, 'npm-cache'),
  npm_config_userconfig: path.join(logs, 'empty-npmrc'),
  npm_config_globalconfig: path.join(logs, 'empty-global-npmrc'),
};

function stop(child, log) {
  if (!child.pid) return;
  if (windows) {
    const result = spawnSync(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'taskkill.exe'),
      ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true, stdio: ['ignore', log, log], timeout: 10_000 });
    return result.status === 0;
  }
  try { process.kill(-child.pid, 'SIGKILL'); return true; }
  catch (error) { return error.code === 'ESRCH'; }
}

function stopWindowsClusters(log) {
  const ctl = path.join(root, 'node_modules', '@embedded-postgres', 'windows-x64', 'native', 'bin', 'pg_ctl.exe');
  if (!existsSync(databases)) return;
  for (const entry of readdirSync(databases, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^[a-f0-9-]{36}$/.test(entry.name)) continue;
    const directory = path.join(databases, entry.name);
    const options = { windowsHide: true, stdio: ['ignore', log, log], timeout: 40_000 };
    const status = spawnSync(ctl, ['status', '-D', directory], options);
    if (status.status === 0) {
      const result = spawnSync(ctl, ['stop', '-D', directory, '-m', 'fast', '-w', '-t', '30'], options);
      if (result.status !== 0) writeSync(log, 'Falha no encerramento do PostgreSQL de teste em ' + directory + '\n');
    } else if (status.error || ![3, 4].includes(status.status)) {
      writeSync(log, 'Não foi possível confirmar o estado do PostgreSQL de teste em ' + directory + '\n');
    }
  }
}

async function run(check) {
  const filename = path.join(logs, check.replace(':', '-') + '.log');
  const log = openSync(filename, 'wx', 0o600);
  const args = steps[check];
  writeSync(log, 'npm ' + args.join(' ') + '\n');
  if (check === "build" && [".env", ".env.local", ".env.production", ".env.production.local"].some(file => existsSync(path.join(root, file)))) {
    writeSync(log, "Use um worktree sem arquivos de ambiente carregados automaticamente pelo build.\n");
    closeSync(log);
    return "arquivos de ambiente presentes";
  }
  let abort;
  try {
    const child = npm ? spawn(process.execPath, [npm, ...args], {
      cwd: root, env, detached: !windows, windowsHide: true, stdio: ['ignore', log, log],
    }) : spawn(windows ? 'npm.cmd' : 'npm', args, {
      cwd: root, env, shell: windows, detached: !windows, windowsHide: true, stdio: ['ignore', log, log],
    });
    const result = await new Promise(resolve => {
      let stopReason;
      let shutdownTimer;
      const finish = message => {
        clearTimeout(timer);
        clearTimeout(shutdownTimer);
        resolve(message);
      };
      abort = reason => {
        if (stopReason) return;
        stopReason = reason;
        interrupted = true;
        if (child.pid && !stop(child, log)) writeSync(log, 'Encerramento da árvore não confirmado.\n');
        if (windows && check === 'test:integration') stopWindowsClusters(log);
        shutdownTimer = setTimeout(() => {
          child.unref();
          finish(stopReason + ' e encerramento do processo não confirmado');
        }, 5000);
      };
      const timer = setTimeout(() => abort('tempo limite excedido'), limit);
      child.once('error', () => finish(stopReason || 'falha ao iniciar'));
      child.once('close', (code, signal) => finish(stopReason || (code === 0 ? '' : signal ?? 'código ' + code)));
      process.once('SIGINT', interrupt);
      process.once('SIGTERM', interrupt);
    });
    writeSync(log, '\nResultado: ' + (result || 'aprovado') + '\n');
    return result;
  } finally {
    process.removeListener('SIGINT', interrupt);
    process.removeListener('SIGTERM', interrupt);
    closeSync(log);
  }

  function interrupt() {
    interrupted = true;
    abort?.('interrompido');
  }
}

let interrupted = false;
let failed = false;
console.log('Logs locais: ' + path.relative(root, logs));
for (const check of checks) {
  if (interrupted) break;
  const start = performance.now();
  const status = await run(check);
  const duration = ((performance.now() - start) / 1000).toFixed(1) + ' s';
  failed ||= Boolean(status);
  console.log((status ? 'FALHOU' : 'OK') + '  ' + check + ' · ' + duration + (status ? ' (' + status + ')' : ''));
}
process.exitCode = failed ? 1 : 0;
