import { bankServiceCredentials, finpilotEnv } from './finpilot-env.mjs';
import { z } from 'zod';
import { bankCapabilities } from './bank-capabilities';
import { createHash } from 'node:crypto';
import { readBoundedJson } from './bounded-response';
import { RepositoryError } from './repository';

export const bankOwner = (owner: string) => createHash('sha256').update(owner).digest('hex');
export const bankProfile = () => finpilotEnv('BANK_PROFILE');
export function bankingConfigured() {
  return bankCapabilities(bankProfile()).method !== "disabled";
}

// The personal grant is for one preselected Better Auth subject, never an email or a browser claim.
export function personalOwner(owner: string) {
  return process.env.AZURE_AUTH_MODE === 'email' && owner.startsWith('email:') && owner.length > 6 &&
    bankOwner(owner) === finpilotEnv('BANK_PERSONAL_OWNER');
}

export async function bankService(owner: string, generation: string, path: string, method = 'GET', payload?: unknown) {
  const profile = bankProfile() || finpilotEnv('BANK_STORAGE_PROFILE');
  const store = finpilotEnv('BANK_STORE_ID');
  const unavailable = () => new RepositoryError(503, 'Serviço bancário indisponível. A operação não foi concluída. Tente novamente.');
  if (!store || bankCapabilities(profile).method === "disabled" ||
      (profile === 'personal' && !personalOwner(owner))) throw unavailable();
  try {
    const { base, secret } = bankServiceCredentials();
    if (!base || !secret || secret.length < 32) throw unavailable();
    const url = new URL(base);
    const loopback = ['127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
        ((profile === 'synthetic' || profile === 'personal') && !loopback) ||
        (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:'))) throw unavailable();
    url.pathname = path;
    const signal = AbortSignal.timeout(method === 'POST' && (path.endsWith('/sync') || path === '/personal/connect') ? 60000 : 12000);
    const response = await fetch(url, { method, signal, redirect: 'error', cache: 'no-store',
      headers: { Authorization: 'Bearer ' + secret, 'X-LAS-Owner': bankOwner(owner), 'X-LAS-Generation': generation, 'X-LAS-Profile': profile!, 'X-LAS-Store': store,
        'Content-Type': 'application/json' }, body: payload === undefined ? undefined : JSON.stringify(payload) });
    if (response.status === 409 || response.status === 404 || response.status === 403) {
      await response.body?.cancel();
      throw new RepositoryError(response.status, 'Operação bancária bloqueada. Atualize os dados da conta.');
    }
    const fullSnapshot = profile === 'personal' && (path === '/accounts' || path === '/privacy/export');
    return await readBoundedJson(response, signal, (fullSnapshot ? 32 : 8) * 1024 * 1024);
  } catch (error) {
    if (error instanceof RepositoryError) throw error;
    throw unavailable();
  }
}

const amount = z.string().regex(/^-?\d+(?:\.\d+)?$/);
const holding = z.object({ id: z.uuid(), name: z.string(), currencyCode: z.string(), balance: amount });
const movement = z.object({ id: z.uuid(), accountId: z.uuid(), description: z.string(), category: z.string().nullable(),
  amount, currencyCode: z.string(), date: z.string(), status: z.string() });
const bankExport = z.object({
  snapshotAt: z.iso.datetime({ offset: true }), complete: z.literal(true), subject: z.string(), generation: z.string(),
  connections: z.array(z.object({
    status: z.enum(['ready', 'expired', 'revoked', 'pending', 'unavailable']).optional(),
    reviews: z.record(z.uuid(), z.object({ kind: z.enum(['match', 'individual', 'transfer', 'invoice']),
      localId: z.string().max(160).optional(), category: z.string().max(32).optional() })).optional(),
    reference: z.uuid(), revocationPending: z.boolean(), institution: z.string().nullable(),
    updated: z.string().nullable(), expires: z.string().nullable(), accounts: z.array(holding.extend({ type: z.string() })),
    investments: z.array(holding).optional(), transactions: z.array(movement) })),
  preferences: z.object({ education: z.boolean(), totals: z.boolean(), details: z.boolean(), memory: z.boolean(), external: z.literal(false) }),
  memory: z.object({ month: z.string(), lesson: z.string() }).nullable(),
});

export async function exportBankData(owner: string, generation: string) {
  const result = bankExport.safeParse(await bankService(owner, generation, '/privacy/export'));
  if (!result.success || result.data.subject !== bankOwner(owner) || result.data.generation !== generation) throw new RepositoryError(503, 'A exportação bancária está incompleta. Tente novamente.');
  return { snapshotAt: result.data.snapshotAt, connections: result.data.connections, preferences: result.data.preferences, memory: result.data.memory };
}
