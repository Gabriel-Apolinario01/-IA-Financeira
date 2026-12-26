import { fixtureEnv } from '../fixture-env.mjs';
import { finpilotEnv } from '../../lib/finpilot-env.mjs';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import { getMigrations } from 'better-auth/db/migration';
import { migrateEmailAuth } from '../../lib/auth-migration.mjs';
import { createEmailAuth } from '../../lib/auth-config.mjs';
import { azurePostgresPool, closeAzurePostgresPool } from '../../lib/azure-postgres';

export async function authFixture(t: TestContext, legacySchema = false) {
  const inherited = process.env;
  process.env = fixtureEnv(inherited);
  t.after(() => { process.env = inherited; });
  const root = path.resolve(finpilotEnv('VALIDATION_PG_ROOT') || '.test-data');
  const databaseDir = path.resolve(root, randomUUID());
  assert.ok(databaseDir.startsWith(root + path.sep));
  await mkdir(root, { recursive: true });
  const port = Number(process.env.TEST_POSTGRES_PORT || 55439), password = randomBytes(24).toString('hex');
  const cluster = new EmbeddedPostgres({ databaseDir, port, user: 'postgres', password,
    // Windows/OneDrive may still hold cluster files after shutdown. Keep ignored test files.
    persistent: true, authMethod: 'scram-sha-256', postgresFlags: ['-h', '127.0.0.1'],
    autoRehydrateSymlinks: true, onLog: () => {}, onError: () => {} });
  await cluster.initialise();
  const ctl = path.resolve('node_modules/@embedded-postgres/windows-x64/native/bin/pg_ctl.exe');
  // Windows children can inherit pg_ctl's pipes and keep an execFile callback pending.
  const runCtl = (args: string[]) => new Promise<void>((resolve, reject) => {
    const child = spawn(ctl, args, { stdio: 'ignore', windowsHide: true });
    child.once('error', reject);
    child.once('exit', code => code === 0 ? resolve() : reject(new Error(`pg_ctl ${args[0]} falhou (${code}).`)));
  });
  if (process.platform === 'win32') {
    assert.ok(Number.isInteger(port) && port > 0 && port <= 65535);
    await runCtl(['start', '-D', databaseDir, '-l', path.join(databaseDir, 'server.log'),
      '-o', `-h 127.0.0.1 -p ${port}`, '-w', '-t', '30']);
  } else await cluster.start();
  t.after(async () => {
    try { await closeAzurePostgresPool(); }
    finally {
      if (process.platform === 'win32') {
        await runCtl(['stop', '-D', databaseDir, '-m', 'fast', '-w', '-t', '30']);
      } else await cluster.stop();
    }
  });
  process.env.AZURE_POSTGRES_CONNECTION_STRING = `postgresql://postgres:${password}@127.0.0.1:${port}/postgres`;
  process.env.AZURE_POSTGRES_SSL = 'false'; process.env.AZURE_AUTH_MODE = 'email';
  process.env.BETTER_AUTH_SECRET = randomBytes(32).toString('hex');
  process.env.BETTER_AUTH_URL = 'http://localhost:5174';
  process.env.AI_ENABLED = 'false';
  process.env.FINPILOT_EMAIL_FLOWS = 'false';
  process.env.FINPILOT_REQUIRE_VERIFIED_EMAIL = 'false';
  process.env.FINPILOT_BANK_STORAGE = 'never-provisioned'; // Fresh local cluster created above.
  const pool = azurePostgresPool();
  const sql = await readFile(new URL('../../db/azure-postgresql.sql', import.meta.url), 'utf8');
  await pool.query(sql);
  const auth = createEmailAuth(pool);
  if (legacySchema) await (await getMigrations({ ...auth.options, plugins: [] })).runMigrations();
  else await migrateEmailAuth(pool, auth);
  const request = (route: string, body?: unknown, cookie = '', origin = process.env.BETTER_AUTH_URL!) => new Request(`${process.env.BETTER_AUTH_URL}${route}`, {
    method: body === undefined ? 'GET' : 'POST', headers: { origin, cookie, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const cookieOf = (response: Response) => response.headers.getSetCookie().map(item => item.split(';')[0]).join('; ');
  return { pool, sql, auth, request, cookieOf };
}
