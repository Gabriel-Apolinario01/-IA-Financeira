import { finpilotEnv } from './finpilot-env.mjs';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { bankOwner, bankService, bankingConfigured, exportBankData, personalOwner } from './bank-service';
import type { PoolClient } from 'pg';
import { azurePostgresPool, inTransaction } from './azure-postgres';
import { emptyState } from './demo';
import { RepositoryError } from './repository';
import { consentPurposes, type FinanceState, type Transaction } from './types';

export type PrivacyAction = 'export' | 'clear' | 'delete-account';
export type PrivacyIdentity = {
  id: string; name: string; email: string;
  local?: { sessionId: string; credentialVersion: string; mfa: boolean };
};

export async function credentialVersion(id: string) {
  const result = await azurePostgresPool().query('SELECT "updatedAt"::text AS version FROM account WHERE "userId" = $1 AND "providerId" = \'credential\'', [id]);
  if (result.rowCount !== 1) throw new RepositoryError(403, 'Confirme seu acesso novamente.');
  return result.rows[0].version as string;
}

async function lockIdentity(client: PoolClient, identity: PrivacyIdentity) {
  const proof = identity.local!;
  const result = await client.query(`
    SELECT u.id, u.name, u.email, u."emailVerified", u."createdAt", u."updatedAt", u."twoFactorEnabled"
    FROM "user" u JOIN session s ON s."userId" = u.id JOIN account a ON a."userId" = u.id
    WHERE u.id = $1 AND s.id = $2 AND s."expiresAt" > now() AND a."providerId" = 'credential'
      AND a."updatedAt"::text = $3 AND coalesce(u."twoFactorEnabled", false) = $4
    FOR UPDATE OF u, s, a`, [identity.id, proof.sessionId, proof.credentialVersion, proof.mfa]);
  if (result.rowCount !== 1) throw new RepositoryError(403, 'A sessão ou a credencial mudou. Entre novamente.');
  return result.rows[0];
}

async function deleteLocalAccount(client: PoolClient, id: string, email: string) {
  const enrollment = 'las-enroll:' + id;
  const hashedEnrollment = createHash('sha256').update(enrollment).digest('base64url');
  await client.query(`DELETE FROM verification WHERE value IN ($1, $2)
    OR value IN (SELECT id FROM session WHERE "userId" = $1)
    OR identifier IN ($3, $4)
    OR identifier IN (SELECT '2fa-attempts-' || identifier FROM verification WHERE value = $1)`,
    [id, 'totp:' + id, enrollment, hashedEnrollment]);
  const emailKey = createHmac('sha256', process.env.BETTER_AUTH_SECRET!).update(email.trim().toLowerCase()).digest('hex');
  await client.query('DELETE FROM rate_limits WHERE owner_id = $1', ['auth:' + emailKey]);
  // Foreign keys cover credentials, sessions, factors, workspaces and per-user quotas.
  await client.query('DELETE FROM "user" WHERE id = $1', [id]);
}

export async function privacyOperation(action: PrivacyAction, identity: PrivacyIdentity, generation?: unknown) {
  const owner = identity.local ? 'email:' + identity.id : identity.id;
  const pool = azurePostgresPool();
  const checkProof = (client: PoolClient) => identity.local ? lockIdentity(client, identity) :
    Promise.resolve({ id: identity.id, name: identity.name, email: identity.email });
  const lock = (client: PoolClient) => client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [bankOwner(owner)]);
  const prepared = await inTransaction(await pool.connect(), async client => {
    await lock(client);
    await checkProof(client);
    const result = await client.query('SELECT generation, bank_closing, bank_required, bank_store, bank_profile FROM workspaces WHERE owner_id=$1 FOR UPDATE', [owner]);
    const row = result.rows[0];
    if (!row || ((action !== 'export' || generation !== undefined) && generation !== row.generation) ||
        (row.bank_closing && row.bank_closing !== action)) throw new RepositoryError(409, 'Atualize os dados e confira a operação pendente.');
    if (action === 'delete-account' && !identity.local) throw new RepositoryError(403, 'Identidade externa.');
    // A second login on a dedicated personal installation cannot provision banking.
    // Never waive an existing obligation, even if the configured owner changes.
    const unboundPeer = finpilotEnv('BANK_PROFILE') === 'personal' && !personalOwner(owner) &&
      !row.bank_required && !row.bank_store && !row.bank_profile && !row.bank_closing;
    const required = !unboundPeer && (row.bank_required || bankingConfigured() || finpilotEnv('BANK_STORAGE') !== 'never-provisioned');
    const store = finpilotEnv('BANK_STORE_ID');
    const profile = finpilotEnv('BANK_PROFILE') || finpilotEnv('BANK_STORAGE_PROFILE');
    const mismatch = (row.bank_store && row.bank_store !== store) || (row.bank_profile && row.bank_profile !== profile);
    if (required && action !== 'export') {
      // Clearing before the first connection must leave a valid empty personal deployment.
      const bind = profile === 'personal' && personalOwner(owner) && !mismatch && store && !row.bank_store && !row.bank_profile;
      if (bind) await client.query('UPDATE workspaces SET bank_required=true, bank_closing=$2, bank_profile=$3, bank_store=$4 WHERE owner_id=$1', [owner, action, profile, store]);
      else await client.query('UPDATE workspaces SET bank_required=true, bank_closing=$2 WHERE owner_id=$1', [owner, action]);
    }
    return { generation: row.generation as string, required, mismatch, store, profile };
  });
  let banking: unknown = { connections: [], preferences: null, memory: null };
  if (prepared.mismatch) throw new RepositoryError(503, 'Restaure a configuração do armazenamento bancário para retomar a operação.');
  if (prepared.required) {
    if (action === 'export') banking = await exportBankData(owner, prepared.generation);
    else {
      const result = await bankService(owner, prepared.generation, '/privacy/erase', 'DELETE');
      if (!result || typeof result !== 'object' || !('complete' in result) || result.complete !== true ||
          !('subject' in result) || result.subject !== bankOwner(owner) || !('generation' in result) || result.generation !== prepared.generation)
        throw new RepositoryError(503, 'Exclusão bancária pendente. Repita a mesma operação.');
    }
  }
  const client = await pool.connect();
  return inTransaction(client, async () => {
    await lock(client);
    const registration = await checkProof(client);
    const current = await client.query('SELECT generation, bank_closing, bank_required, bank_store, bank_profile FROM workspaces WHERE owner_id=$1 FOR UPDATE', [owner]);
    const rowNow = current.rows[0];
    if (!rowNow || rowNow.generation !== prepared.generation || (rowNow.bank_required && !prepared.required) ||
        (rowNow.bank_store && rowNow.bank_store !== prepared.store) || (rowNow.bank_profile && rowNow.bank_profile !== prepared.profile) ||
        rowNow.bank_closing !== (prepared.required && action !== 'export' ? action : null))
      throw new RepositoryError(409, 'A operação mudou. Atualize as configurações.');
    if (action === 'delete-account') {
      if (!identity.local) throw new RepositoryError(403, 'A identidade externa é gerenciada pelo provedor.');
      await deleteLocalAccount(client, identity.id, registration.email);
      return;
    }
    if (action === 'clear') {
      if (typeof generation !== 'string') throw new RepositoryError(400, 'Reabra as configurações para confirmar a versão atual.');
      const cleared = await client.query(`UPDATE workspaces SET state_json = $1, processed_json = '{}', revision = 0,
        bank_closing = NULL, generation = $2, updated_at = $3 WHERE owner_id = $4 AND generation = $5`,
        [JSON.stringify(emptyState()), randomUUID(), new Date().toISOString(), owner, generation]);
      if (cleared.rowCount !== 1) throw new RepositoryError(409, 'Os dados já foram reiniciados. Atualize a página.');
      return;
    }
    const { rows } = await client.query('SELECT state_json, revision, created_at, updated_at FROM workspaces WHERE owner_id = $1', [owner]);
    const row = rows[0];
    const state: FinanceState = row ? JSON.parse(row.state_json) : emptyState();
    const sessions = identity.local ? (await client.query('SELECT "createdAt", "updatedAt", "expiresAt" FROM session WHERE "userId" = $1 AND "expiresAt" > now() ORDER BY "createdAt"', [identity.id])).rows : [];
    return {
      schemaVersion: 2, app: 'FinPilot', banking, exportedAt: new Date().toISOString(), registration, sessions, state,
      consents: Object.fromEntries(consentPurposes.map(key => [key, {
        enabled: Boolean(state.profile[key]), ...state.profile.consentChoices?.[key],
      }])),
      metadata: { currency: 'BRL', monetaryUnit: 'centavo', revision: row?.revision ?? 0,
        createdAt: row?.created_at ?? null, updatedAt: row?.updated_at ?? null },
      excluded: ['Credenciais e provas de segurança', 'Contadores operacionais e recibos internos', 'Backups e registros internos dos provedores'],
    };
  });
}

export function transactionCsv(rows: Transaction[]) {
  const escape = (v: string | number) => {
    const text = String(v);
    const safe = /^[\s\uFEFF]*[=+@\-]|^[\t\r\n]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  return '\uFEFF' + [['Data', 'Descrição', 'Tipo', 'Natureza', 'Categoria', 'Valor em centavos', 'Situação', 'Observação'],
    ...rows.map(row => [row.date, row.description, row.type, row.nature ?? row.type, row.category, row.amount, row.status, row.note ?? ''])]
    .map(row => row.map(escape).join(';')).join('\r\n') + '\r\n';
}
