import { verifyAccountProof } from '../../../lib/account-proof';
import { credentialVersion, privacyOperation, transactionCsv, type PrivacyAction, type PrivacyIdentity } from '../../../lib/privacy';
import { RepositoryError } from '../../../lib/repository';
import { getAzureUser } from '../../azure-auth';
import { authenticatedContext, errorResponse, jsonBody, jsonResponse } from '../_shared';

export const dynamic = 'force-dynamic';

function recentAzureProof(time?: number) {
  const age = Date.now() - (time ?? 0);
  return age >= 0 && age < 300_000;
}

export async function GET(request: Request) {
  try {
    const { session, ownerId, repository, closing } = await authenticatedContext(request, true);
    const azure = session ? null : getAzureUser(request.headers);
    const { generation } = await repository.get(ownerId);
    return jsonResponse({ closing, name: session?.user.name ?? azure?.displayName, email: session?.user.email ?? azure?.email,
      local: Boolean(session), mfa: Boolean(session?.user.twoFactorEnabled), generation,
      canManage: Boolean(session) || recentAzureProof(azure?.authenticatedAt) });
  } catch (error) { return errorResponse(error); }
}

async function manage(request: Request, deleting: boolean) {
  let action: PrivacyAction | undefined;
  try {
    const { session, ownerId, repository } = await authenticatedContext(request, true);
    const body = await jsonBody(request, 4096);
    if (Object.keys(body).some(key => !['action','format','generation','confirmation','password','factor','code'].includes(key))) {
      throw new RepositoryError(400, 'Campo de privacidade inválido.');
    }
    if (deleting && (body.action === 'clear' || body.action === 'delete-account')) action = body.action;
    else if (!deleting && body.action === 'export') action = 'export';
    else throw new RepositoryError(400, 'Selecione uma operação de privacidade.');
    if (action !== 'export') {
      const phrase = action === 'clear' ? 'EXCLUIR DADOS' : 'EXCLUIR CONTA';
      if (body.confirmation !== phrase) throw new RepositoryError(400, 'Confira a frase de confirmação.');
      console.info('privacy_request', action);
    }
    await repository.consumeRate(ownerId, 'privacy', 10);
    let identity: PrivacyIdentity;
    if (session) {
      const { user } = session;
      const mfa = Boolean(user.twoFactorEnabled);
      const version = await credentialVersion(user.id);
      await verifyAccountProof(request.headers, user.id, mfa, body);
      identity = { id: user.id, name: user.name, email: user.email, local: { sessionId: session.session.id, credentialVersion: version, mfa } };
    } else {
      const azure = getAzureUser(request.headers);
      if (action === 'delete-account' || !azure || !recentAzureProof(azure.authenticatedAt)) {
        throw new RepositoryError(403, 'Esta operação exige uma confirmação de identidade indisponível nesta sessão externa.');
      }
      identity = { id: azure.userId, name: azure.displayName, email: azure.email };
    }
    await repository.get(ownerId);
    const data = await privacyOperation(action, identity, body.generation);
    console.info('privacy_completed', action);
    if (data && body.format === 'csv') return new Response(transactionCsv(data.state.transactions), { headers: {
      'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="finpilot-transacoes.csv"',
      'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', vary: 'Cookie',
    } });
    if (data) return jsonResponse(data, 200, { 'content-disposition': 'attachment; filename="finpilot-dados.json"' });
    return jsonResponse({ deleted: true });
  } catch (error) {
    if (action) console.info('privacy_failed', action, error instanceof RepositoryError ? error.status : 503);
    return errorResponse(error);
  }
}

export const POST = (request: Request) => manage(request, false);
export const DELETE = (request: Request) => manage(request, true);
