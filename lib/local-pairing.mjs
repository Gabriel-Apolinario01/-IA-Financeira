import { execFile } from 'node:child_process';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { link, open, unlink } from 'node:fs/promises';
import { promisify } from 'node:util';

export const pairingCodePattern = /^[A-Za-z0-9_-]{16}$/;
export const pairingWindowMinutes = 10;

// Keep the browser and CLI on the same live authorization conditions.
const candidates = `
  SELECT s.id AS session_id, w.owner_id, w.generation,
    LEAST(s."expiresAt", s."createdAt" + interval '${pairingWindowMinutes} minutes') AS expires_at
  FROM session s
  JOIN "user" u ON u.id=s."userId"
  JOIN workspaces w ON w.email_user_id=u.id AND w.owner_id='email:' || u.id
  JOIN bank_deployment d ON d.singleton AND d.profile='personal' AND d.store_id=$1::uuid
  WHERE s."expiresAt">statement_timestamp()
    AND s."createdAt">statement_timestamp() - interval '${pairingWindowMinutes} minutes'
    AND s."createdAt"<=statement_timestamp()
    AND w.bank_closing IS NULL
    AND (w.bank_store IS NULL OR w.bank_store=d.store_id)
    AND (w.bank_profile IS NULL OR w.bank_profile=d.profile)
`;

export const pairingSessionSql = candidates + ' AND s.id=$2 AND w.owner_id=$3 AND w.generation=$4';
export const pairingEmailSql = candidates + ' AND u.email=$2 FOR SHARE OF s,u,w';

/** @param {string} secret @param {string} store @param {string} origin
 * @param {{session_id: string, owner_id: string, generation: string}} row */
export function pairingCode(secret, store, origin, row) {
  return createHmac('sha256', secret)
    .update(JSON.stringify(['finpilot-local-owner-v1', store, origin, row.session_id, row.owner_id, row.generation]))
    .digest('base64url').slice(0, 16);
}

/** @param {string} supplied @param {string} expected */
export function matchesPairingCode(supplied, expected) {
  return pairingCodePattern.test(supplied) && pairingCodePattern.test(expected)
    && timingSafeEqual(Buffer.from(supplied), Buffer.from(expected));
}

const exec = promisify(execFile);
const moveCommand = [
  'try { [IO.File]::Move($env:FINPILOT_PAIR_TEMP, $env:FINPILOT_PAIR_DEST) }',
  'catch { if ([IO.File]::Exists($env:FINPILOT_PAIR_DEST)) { exit 2 }; exit 1 }',
].join(' ');

/** @param {string} temporary @param {string} ownerFile */
async function moveWithoutReplacing(temporary, ownerFile) {
  if (process.platform !== 'win32') {
    await link(temporary, ownerFile);
    return;
  }
  try {
    await exec('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand',
      Buffer.from(moveCommand, 'utf16le').toString('base64')], {
      env: { ...process.env, FINPILOT_PAIR_TEMP: temporary, FINPILOT_PAIR_DEST: ownerFile },
      windowsHide: true,
    });
  } catch (error) {
    if (error?.code === 2) throw Object.assign(new Error('Owner already pinned'), { code: 'EEXIST' });
    throw error;
  }
}

/** @param {string} ownerFile @param {string} subject */
export async function publishOwner(ownerFile, subject) {
  const temporary = ownerFile + '.' + randomUUID() + '.tmp';
  const handle = await open(temporary, 'wx');
  try {
    try {
      await handle.writeFile(subject + '\n');
      await handle.sync();
    } finally {
      await handle.close();
    }
    await moveWithoutReplacing(temporary, ownerFile);
  } finally {
    await unlink(temporary).catch(() => {});
  }
}
