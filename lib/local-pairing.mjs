import { execFile } from 'node:child_process';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { link, lstat, open, unlink } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

export const pairingCodePattern = /^[A-Za-z0-9_-]{16}$/;
export const pairingWindowMinutes = 10;

const workspace = `
  FROM "user" u
  JOIN workspaces w ON w.email_user_id=u.id AND w.owner_id='email:' || u.id
  JOIN bank_deployment d ON d.singleton AND d.profile='personal' AND d.store_id=$1::uuid
`;
const eligible = `
    AND w.bank_closing IS NULL
    AND (w.bank_store IS NULL OR w.bank_store=d.store_id)
    AND (w.bank_profile IS NULL OR w.bank_profile=d.profile)
`;

export const pairingTargetSql = `
  SELECT w.owner_id, w.generation, u.email
  ${workspace}
  WHERE u.email=$2 ${eligible}`;

export const pairingSessionSql = `
  SELECT s.id AS session_id, w.owner_id, w.generation,
    LEAST(s."expiresAt", s."createdAt" + interval '${pairingWindowMinutes} minutes') AS expires_at
  ${workspace}
  JOIN session s ON u.id=s."userId"
  WHERE s.id=$2 AND w.owner_id=$3 AND ($4::text IS NULL OR w.generation=$4)
    AND s."expiresAt">statement_timestamp()
    AND s."createdAt">statement_timestamp() - interval '${pairingWindowMinutes} minutes'
    AND s."createdAt"<=statement_timestamp()
    ${eligible}`;

export function pairingCode() {
  return randomBytes(12).toString('base64url');
}

/** @param {string} supplied @param {string} expected */
export function matchesPairingCode(supplied, expected) {
  return typeof supplied === 'string' && pairingCodePattern.test(supplied) && pairingCodePattern.test(expected)
    && timingSafeEqual(Buffer.from(supplied), Buffer.from(expected));
}

// Local administrator only. This marker can deny a second pairing, never grant
// access or recover the owner. The subject stays exclusively in owner.sha256.
export async function preparePairingLock(admin) {
  await admin.query(`
    CREATE SCHEMA IF NOT EXISTS finpilot_local;
    REVOKE ALL ON SCHEMA finpilot_local FROM PUBLIC;
    CREATE TABLE IF NOT EXISTS finpilot_local.owner_lock (
      locked boolean PRIMARY KEY CHECK (locked)
    );
    REVOKE ALL ON finpilot_local.owner_lock FROM PUBLIC;
  `);
}

export async function rememberPairing(admin) {
  await admin.query('INSERT INTO finpilot_local.owner_lock VALUES (true) ON CONFLICT DO NOTHING');
}

// Only the local migration role can see whether protected tables have rows
// across all owners. Never read provider credentials or return financial data.
export async function installationUnused(admin, ownerFile) {
  try {
    await lstat(path.join(path.dirname(ownerFile), 'personal.json'));
    return false;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const { rows: [row] } = await admin.query(`
    SELECT NOT (
      EXISTS (SELECT 1 FROM finpilot_local.owner_lock)
      OR EXISTS (SELECT 1 FROM workspaces WHERE bank_required OR bank_store IS NOT NULL OR bank_profile IS NOT NULL)
      OR EXISTS (SELECT 1 FROM bank_connections)
      OR EXISTS (SELECT 1 FROM bank_permissions)
    ) AS unused`);
  return row.unused === true;
}

// Only the supervisor knows the expected code. Each Next child has a private
// inherited IPC channel, with no port, database table or shared challenge file.
export function startPairingSupervisor(child, { app, admin = app, ownerFile, store, origin, target, code, expiresAt }) {
  if (!child.connected || !pairingCodePattern.test(code) || !Number.isFinite(expiresAt)) throw Error('pairing');
  const cancellation = new AbortController();
  let attempts = 5;
  let claimed = false;
  let closed = false;
  let resolve;
  const finished = new Promise(done => { resolve = done; });
  const timer = setTimeout(() => finish('expired'), Math.max(0, expiresAt - Date.now()));

  function finish(reason) {
    closed = true;
    cancellation.abort();
    clearTimeout(timer);
    if (!claimed) resolve(reason);
  }
  function close() {
    finish('closed');
    child.off('message', receive);
    child.off('disconnect', close);
  }

  async function confirm(sessionId) {
    const db = await app.connect();
    try {
      await db.query('BEGIN');
      await db.query("SET LOCAL statement_timeout='5s'");
      const { rows: [row] } = await db.query(pairingSessionSql + ' AND u.email=$5 FOR SHARE OF s,u,w',
        [store, sessionId, target.owner_id, target.generation, target.email]);
      if (!row || closed) return 'expired';
      if (!await installationUnused(admin, ownerFile)) return 'restore';
      const deadline = Math.min(expiresAt, row.expires_at.getTime());
      if (Date.now() >= deadline) return 'expired';
      const subject = createHash('sha256').update(row.owner_id).digest('hex');
      await publishOwner(ownerFile, subject, { deadline, signal: cancellation.signal });
      // Do not acknowledge until both writes succeed. A crash between them
      // leaves the exclusive file in place and normal startup repairs the lock.
      await rememberPairing(admin);
      return 'linked';
    } finally {
      // The transaction only holds read locks. The file publication is the commit point.
      try { await db.query('ROLLBACK'); db.release(); }
      catch { db.release(true); }
    }
  }

  async function receive(message) {
    if (message?.type !== 'pair-owner' || typeof message.id !== 'string') return;
    function reply(status) {
      if (child.connected) child.send({ type: 'pair-result', id: message.id, status }, () => {});
    }
    if (claimed || closed || Date.now() >= expiresAt) return reply('expired');
    if (message.store !== store || message.origin !== origin || message.owner_id !== target.owner_id
      || message.generation !== target.generation) return reply('mismatch');
    if (!matchesPairingCode(message.code, code)) {
      if (--attempts > 0) return reply('invalid');
      reply('locked');
      finish('locked');
      return;
    }

    // Consume before the first await, even if the final live checks fail.
    claimed = true;
    const result = await confirm(message.session_id).catch(error =>
      error.code === 'EXPIRED' || error.name === 'AbortError' ? 'expired' : 'failed');
    reply(result);
    claimed = false;
    finish(result);
  }

  child.on('message', receive);
  child.once('disconnect', close);
  return { finished, close };
}

const exec = promisify(execFile);
const moveCommand = [
  'if ([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -ge [long]$env:FINPILOT_PAIR_DEADLINE) { exit 3 }',
  'try { [IO.File]::Move($env:FINPILOT_PAIR_TEMP, $env:FINPILOT_PAIR_DEST) }',
  'catch { if ([IO.File]::Exists($env:FINPILOT_PAIR_DEST)) { exit 2 }; exit 1 }',
].join(' ');

const expired = () => Object.assign(new Error('Pairing expired'), { code: 'EXPIRED' });

async function moveWithoutReplacing(temporary, ownerFile, deadline, signal) {
  signal?.throwIfAborted();
  if (!Number.isSafeInteger(deadline) || Date.now() >= deadline) throw expired();
  if (process.platform !== 'win32') {
    await link(temporary, ownerFile);
    return;
  }
  try {
    const powershell = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    await exec(powershell, ['-NoProfile', '-NonInteractive', '-EncodedCommand',
      Buffer.from(moveCommand, 'utf16le').toString('base64')], {
      env: { SystemRoot: process.env.SystemRoot, WINDIR: process.env.WINDIR,
        TEMP: process.env.TEMP, TMP: process.env.TMP, FINPILOT_PAIR_TEMP: temporary, FINPILOT_PAIR_DEST: ownerFile,
        FINPILOT_PAIR_DEADLINE: String(deadline) },
      windowsHide: true, signal, timeout: 5000,
    });
  } catch (error) {
    if (error?.code === 3) throw expired();
    if (error?.code === 2) throw Object.assign(new Error('Owner already pinned'), { code: 'EEXIST' });
    throw error;
  }
}

/** @param {string} ownerFile @param {string} subject
 * @param {{deadline?: number, signal?: AbortSignal}} options */
export async function publishOwner(ownerFile, subject, { deadline = Number.MAX_SAFE_INTEGER, signal } = {}) {
  const temporary = ownerFile + '.' + randomUUID() + '.tmp';
  const handle = await open(temporary, 'wx');
  try {
    try {
      await handle.writeFile(subject + '\n');
      await handle.sync();
    } finally {
      await handle.close();
    }
    await moveWithoutReplacing(temporary, ownerFile, deadline, signal);
  } finally {
    await unlink(temporary).catch(() => {});
  }
}
