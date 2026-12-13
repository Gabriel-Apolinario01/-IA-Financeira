import { z } from 'zod';
import { bankProfile, bankService, bankingConfigured } from '../../../lib/bank-service';
import { azurePostgresPool } from '../../../lib/azure-postgres';
import { authenticatedContext, errorResponse, jsonBody, jsonResponse } from '../_shared';
import { RepositoryError } from '../../../lib/repository';

const permissions = z.strictObject({ education: z.boolean(), totals: z.boolean(), details: z.boolean(), external: z.literal(false), memory: z.boolean() });
const action = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('permissions'), grants: permissions }),
  z.strictObject({ action: z.literal('insight'), month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    operation: z.enum(['totals', 'details', 'education']), useExternal: z.boolean().optional() }),
  z.strictObject({ action: z.literal('connect') }),
  z.strictObject({ action: z.literal('attach'), reference: z.uuid(), item: z.uuid() }),
  z.strictObject({ action: z.literal('disconnect'), reference: z.uuid() }),
]);

async function writeAccess(request: Request) {
  const { ownerId, repository } = await authenticatedContext(request);
  const generation = request.headers.get('x-las-generation');
  if (!generation || generation.length > 120) throw new RepositoryError(409, 'Atualize as contas antes de continuar.');
  // Persist the obligation before any request can create banking data.
  const gate = await azurePostgresPool().query(
    'UPDATE workspaces SET bank_required=true, bank_store=$3, bank_profile=$4 WHERE owner_id=$1 AND generation=$2 AND bank_closing IS NULL AND $3::uuid IS NOT NULL AND (bank_store IS NULL OR bank_store=$3) AND (bank_profile IS NULL OR bank_profile=$4) RETURNING generation',
    [ownerId, generation, process.env.LAS_BANK_STORE_ID, bankProfile()]);
  if (!gate.rowCount) throw new RepositoryError(409, 'Operação de privacidade em andamento.');
  return { ownerId, repository, generation };
}

export async function GET(request: Request) {
  try {
    const { ownerId } = await authenticatedContext(request);
    if (!bankingConfigured()) {
      return jsonResponse({ enabled: false, connections: [] });
    }
    // Wait for workspace initialization via /api/state. Never bind a store on a read.
    const { rows } = await azurePostgresPool().query<{ generation: string }>(
      `SELECT generation FROM workspaces WHERE owner_id=$1 AND bank_closing IS NULL
       AND $2::uuid IS NOT NULL AND (bank_store IS NULL OR bank_store=$2)
       AND (bank_profile IS NULL OR bank_profile=$3)`,
      [ownerId, process.env.LAS_BANK_STORE_ID, bankProfile()]);
    if (!rows[0]) throw new RepositoryError(409, 'Confira o espaço financeiro antes de consultar as contas.');
    const { generation } = rows[0];
    const [connections, preferences] = await Promise.all(['/accounts', '/permissions'].map(path => bankService(ownerId, generation, path)));
    return jsonResponse({ enabled: true, profile: bankProfile(), generation, connections, preferences });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const input = action.safeParse(await jsonBody(request, 1024));
    if (!input.success) throw new RepositoryError(400, 'Operação bancária inválida.');
    if (!bankingConfigured()) throw new RepositoryError(503, 'Integração bancária desabilitada.');
    const { ownerId, repository, generation } = await writeAccess(request);
    const data = input.data;
    await repository.consumeRate(ownerId, 'banking', 20);
    if (data.action === 'permissions') return jsonResponse(await bankService(ownerId, generation, '/permissions', 'POST', data.grants));
    if (data.action === 'insight') {
      const result = z.object({ summary: z.string().max(600) }).parse(await bankService(ownerId, generation, '/insight', 'POST', { operation: data.operation, month: data.month }));
      return jsonResponse(result);
    }
    if (data.action === 'connect') return jsonResponse(await bankService(ownerId, generation, '/token', 'POST'));
    if (data.action === 'disconnect') return jsonResponse(await bankService(ownerId, generation, '/accounts/' + data.reference, 'DELETE'));
    return jsonResponse(await bankService(ownerId, generation, '/attach', 'POST', { reference: data.reference, item: data.item }));
  } catch (error) { return errorResponse(error); }
}
