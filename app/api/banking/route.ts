import { finpilotEnv } from '../../../lib/finpilot-env.mjs';
import { z } from 'zod';
import { CATEGORIES, type FinanceState } from '../../../lib/types';
import { bankProfile, bankService, bankingConfigured, personalOwner } from '../../../lib/bank-service';
import { azurePostgresPool } from '../../../lib/azure-postgres';
import { authenticatedContext, errorResponse, jsonBody, jsonResponse } from '../_shared';
import { RepositoryError } from '../../../lib/repository';

const permissions = z.strictObject({ education: z.boolean(), totals: z.boolean(), details: z.boolean(), external: z.literal(false), memory: z.boolean() });
const action = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('review'), reference: z.uuid(), movement: z.uuid(), version: z.string().regex(/^[0-9a-f]{64}$/),
    kind: z.enum(['match', 'individual', 'transfer', 'invoice', 'clear']), localId: z.string().min(1).max(160).optional(),
    category: z.enum(CATEGORIES.map(c => c.id)).optional() }),
  z.strictObject({ action: z.literal('permissions'), grants: permissions }),
  z.strictObject({ action: z.literal('insight'), month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    operation: z.enum(['totals', 'details', 'education']), useExternal: z.boolean().optional() }),
  z.strictObject({ action: z.literal('personal'), slot: z.number().int().min(1).max(5), selection: z.string().regex(/^[0-9a-f]{64}$/) }),
  z.strictObject({ action: z.literal('sync'), reference: z.uuid() }),
  z.strictObject({ action: z.literal('connect') }),
  z.strictObject({ action: z.literal('attach'), reference: z.uuid(), item: z.uuid() }),
  z.strictObject({ action: z.literal('disconnect'), reference: z.uuid() }),
]);

const liveSession = (index: number) => ` AND EXISTS (SELECT 1 FROM session s WHERE s.id=$${index}
  AND s."userId"=workspaces.email_user_id AND s."expiresAt">now())`;

async function writeAccess(request: Request) {
  const { ownerId, repository, session } = await authenticatedContext(request);
  if (bankProfile() === 'personal' && (!session || !personalOwner(ownerId))) throw new RepositoryError(403, 'Acesso pessoal indisponível.');
  const generation = request.headers.get('x-las-generation');
  if (!generation || generation.length > 120) throw new RepositoryError(409, 'Atualize as contas antes de continuar.');
  // Persist the obligation before any request can create banking data.
  const gate = await azurePostgresPool().query(
    'UPDATE workspaces SET bank_required=true, bank_store=$3, bank_profile=$4 WHERE owner_id=$1 AND generation=$2 AND bank_closing IS NULL AND $3::uuid IS NOT NULL AND (bank_store IS NULL OR bank_store=$3) AND (bank_profile IS NULL OR bank_profile=$4)' +
      (session ? liveSession(5) : '') + ' RETURNING generation',
    [ownerId, generation, finpilotEnv('BANK_STORE_ID'), bankProfile(), ...(session ? [session.session.id] : [])]);
  if (!gate.rowCount) throw new RepositoryError(409, 'Operação de privacidade em andamento.');
  return { ownerId, repository, generation };
}

export async function GET(request: Request) {
  try {
    const { ownerId, session } = await authenticatedContext(request);
    const personal = bankProfile() === 'personal';
    if (!bankingConfigured() || (personal && (!session || !personalOwner(ownerId)))) {
      return jsonResponse({ enabled: false, connections: [] });
    }
    // Wait for workspace initialization via /api/state. Never bind a store on a read.
    const { rows } = await azurePostgresPool().query<{ generation: string }>(
      `SELECT generation FROM workspaces WHERE owner_id=$1 AND bank_closing IS NULL
       AND $2::uuid IS NOT NULL AND (bank_store IS NULL OR bank_store=$2)
       AND (bank_profile IS NULL OR bank_profile=$3)` + (session ? liveSession(4) : ''),
      [ownerId, finpilotEnv('BANK_STORE_ID'), bankProfile(), ...(session ? [session.session.id] : [])]);
    if (!rows[0]) throw new RepositoryError(409, 'Confira o espaço financeiro antes de consultar as contas.');
    const { generation } = rows[0];
    const [connections, preferences] = await Promise.all(['/accounts', '/permissions'].map(path => bankService(ownerId, generation, path)));
    const options = personal && request.headers.get('x-las-options') === '1'
      ? z.object({ slots: z.array(z.number().int().min(1).max(5)).max(5),
          labels: z.array(z.string().min(1).max(80)).max(5).optional(), configured: z.boolean().optional(),
          selection: z.string().regex(/^[0-9a-f]{64}$/) })
        .refine(data => !data.labels || data.labels.length === data.slots.length)
        .parse(await bankService(ownerId, generation, '/personal/options')) : undefined;
    return jsonResponse({ enabled: true, profile: bankProfile(), generation, connections, preferences, options });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const input = action.safeParse(await jsonBody(request, 1024));
    if (!input.success) throw new RepositoryError(400, 'Operação bancária inválida.');
    if (!bankingConfigured()) throw new RepositoryError(503, 'Integração bancária desabilitada.');
    const data = input.data;
    const personal = bankProfile() === 'personal';
    if ((personal && (data.action === 'connect' || data.action === 'attach')) || (!personal && data.action === 'personal'))
      throw new RepositoryError(403, 'Operação incompatível com o ambiente.');
    const { ownerId, repository, generation } = await writeAccess(request);
    await repository.consumeRate(ownerId, 'banking', 20);
    if (data.action === 'review') {
      const { reference, movement, kind, version, category, localId } = data;
      const review = { reference, movement, kind, version };
      if (kind === 'match') {
        // The browser only identifies a candidate. Derive its direction, date and value on the server.
        const result = await azurePostgresPool().query('SELECT state_json FROM workspaces WHERE owner_id=$1 AND generation=$2 AND bank_closing IS NULL', [ownerId, generation]);
        const state: FinanceState | undefined = result.rows[0] && JSON.parse(result.rows[0].state_json);
        const local = state?.transactions.find(t => t.id === localId && t.status === 'realized');
        if (!local) throw new RepositoryError(409, 'O lançamento mudou. Reabra o histórico.');
        return jsonResponse(await bankService(ownerId, generation, '/review', 'POST', {
          ...review, localId: local.id, cents: local.type === 'expense' ? -local.amount : local.amount, date: local.date,
        }));
      }
      return jsonResponse(await bankService(ownerId, generation, '/review', 'POST', { ...review, category: kind === 'individual' ? category : undefined }));
    }
    if (data.action === 'permissions') return jsonResponse(await bankService(ownerId, generation, '/permissions', 'POST', data.grants));
    if (data.action === 'insight') {
      const result = z.object({ summary: z.string().max(600) }).parse(await bankService(ownerId, generation, '/insight', 'POST', { operation: data.operation, month: data.month }));
      return jsonResponse(result);
    }
    if (data.action === 'personal' || data.action === 'sync') {
      const result = data.action === 'personal'
        ? await bankService(ownerId, generation, '/personal/connect', 'POST', { slot: data.slot, selection: data.selection })
        : await bankService(ownerId, generation, '/accounts/' + data.reference + '/sync', 'POST');
      return jsonResponse(z.object({ ok: z.literal(true), reference: z.uuid(), status: z.string().max(25) }).parse(result));
    }
    if (data.action === 'connect') return jsonResponse(await bankService(ownerId, generation, '/token', 'POST'));
    if (data.action === 'disconnect') return jsonResponse(await bankService(ownerId, generation, '/accounts/' + data.reference, 'DELETE'));
    return jsonResponse(await bankService(ownerId, generation, '/attach', 'POST', { reference: data.reference, item: data.item }));
  } catch (error) { return errorResponse(error); }
}
