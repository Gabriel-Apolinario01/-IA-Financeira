import { z } from 'zod';
import { errorResponse, jsonBody, jsonResponse } from '../../_shared';
import { getAuth } from '../../../../lib/auth';
import { azurePostgresPool } from '../../../../lib/azure-postgres';
import { pairingCode, pairingSessionSql } from '../../../../lib/local-pairing.mjs';
import { RepositoryError } from '../../../../lib/repository';

const input = z.strictObject({ generation: z.string().min(1).max(120) });

export async function POST(request: Request) {
  try {
    const { LAS_BANK_PAIRING, LAS_BANK_PROFILE, LAS_BANK_PERSONAL_OWNER, BETTER_AUTH_URL,
      LAS_BANK_STORE_ID, LAS_BANK_SERVICE_SECRET, AZURE_AUTH_MODE } = process.env;
    const origin = BETTER_AUTH_URL && /^http:\/\/127\.0\.0\.1:\d{4,5}$/.test(BETTER_AUTH_URL) ? BETTER_AUTH_URL : '';
    if (AZURE_AUTH_MODE !== 'email' || LAS_BANK_PAIRING !== '1' || LAS_BANK_PROFILE !== 'personal'
      || LAS_BANK_PERSONAL_OWNER !== '' || !origin || !LAS_BANK_STORE_ID
      || !LAS_BANK_SERVICE_SECRET || !/^[0-9a-f]{64}$/.test(LAS_BANK_SERVICE_SECRET)) {
      throw new RepositoryError(404, 'Vinculação local indisponível.');
    }
    if (request.headers.get('host') !== new URL(origin).host) {
      throw new RepositoryError(403, 'Abra o endereço local indicado no terminal.');
    }
    const body = input.safeParse(await jsonBody(request, 512));
    if (!body.success) throw new RepositoryError(400, 'Espaço financeiro inválido. Atualize a página.');
    const auth = getAuth();
    const session = await auth.api.getSession({ headers: request.headers, query: { disableRefresh: true, disableCookieCache: true } });
    if (!session) throw new RepositoryError(401, 'Entre na sua conta para continuar.');
    if (auth.options.emailAndPassword.requireEmailVerification && !session.user.emailVerified) {
      throw new RepositoryError(403, 'Confirme seu e-mail para continuar.');
    }
    const { rows: [row] } = await azurePostgresPool().query<{
      session_id: string; owner_id: string; generation: string; expires_at: Date;
    }>(pairingSessionSql, [LAS_BANK_STORE_ID, session.session.id, 'email:' + session.user.id, body.data.generation]);
    if (!row) throw new RepositoryError(409, 'Atualize a página e entre novamente na sua conta para gerar o código.');
    return jsonResponse({
      code: pairingCode(LAS_BANK_SERVICE_SECRET, LAS_BANK_STORE_ID, origin, row),
      expiresAt: row.expires_at.toISOString(),
    });
  } catch (error) { return errorResponse(error); }
}
