import { emailAuth, account, accepted, reserve, spendTotp, factorCode, verifyAccountProof } from '../../../lib/account-proof';
import { azurePostgresGateway } from '../../../lib/azure-postgres';
import { consumeRate, RepositoryError } from '../../../lib/repository';
import { errorResponse, jsonBody, jsonResponse } from '../_shared';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function sessionLabel(agent: string | null | undefined) {
  if (!agent) return 'Navegador não informado';
  for (const [pattern, label] of [[/Edg\//, 'Edge'], [/Firefox\//, 'Firefox'], [/Chrome\//, 'Chrome'], [/Safari\//, 'Safari']] as const) {
    if (pattern.test(agent)) return label;
  }
  return 'Outro navegador';
}

export async function GET(request: Request) {
  try {
    const { user, session } = await account(request.headers);
    const sessions = await emailAuth().api.listSessions({ headers: request.headers });
    return jsonResponse({ enabled: Boolean(user.twoFactorEnabled), sessions: sessions.map(item => ({
      id: item.id, current: item.id === session.id, createdAt: item.createdAt, updatedAt: item.updatedAt,
      browser: sessionLabel(item.userAgent),
    })) });
  } catch (error) { return errorResponse(error); }
}

function result(body: unknown, response?: Response) {
  const headers = new Headers();
  for (const cookie of response?.headers.getSetCookie() ?? []) headers.append('set-cookie', cookie);
  return jsonResponse(body, 200, headers);
}

export async function POST(request: Request) {
  try {
    const auth = emailAuth();
    const headers = request.headers;
    const body = await jsonBody(request, 4096);
    if ('trustDevice' in body || 'userId' in body) throw new RepositoryError(400, 'Campo indisponível.');
    const { action, password, code, factor } = body;
    if (action === 'challenge') {
      const value = factorCode(factor, code);
      if (await auth.api.getSession({ headers })) throw new RepositoryError(409, 'Esta sessão já está autenticada.');
      const path = factor === 'backup' ? 'verify-backup-code' : 'verify-totp';
      const response = accepted(await auth.handler(new Request(process.env.BETTER_AUTH_URL + '/api/auth/two-factor/' + path,
        { method: 'POST', headers: { cookie: headers.get('cookie') ?? '', origin: process.env.BETTER_AUTH_URL!, 'content-type': 'application/json',
          'user-agent': headers.get('user-agent') ?? '' }, body: JSON.stringify({ code: value, trustDevice: false }) })));
      const data = await response.json();
      if (factor === 'totp') {
        try { await spendTotp(data.user.id, value); }
        catch (error) { await (await auth.$context).internalAdapter.deleteSession(data.token); throw error; }
      }
      return result({ success: true }, response);
    }

    const { user, session } = await account(headers);
    const { internalAdapter } = await auth.$context;
    await consumeRate(azurePostgresGateway(), Date.now(), user.id, 'account-security', 20);
    if (action === 'revoke-others') {
      accepted(await auth.api.revokeOtherSessions({ headers, asResponse: true }));
      return result({ success: true });
    }
    if (action === 'revoke') {
      const target = (await auth.api.listSessions({ headers })).find(s => s.id === body.sessionId);
      if (!target) throw new RepositoryError(404, 'Sessão indisponível.');
      const response = accepted(await auth.api.revokeSession({ headers, body: { token: target.token }, asResponse: true }));
      return result({ success: true }, response);
    }
    const pending = 'las-enroll:' + user.id;
    if (action === 'enable') {
      if (user.twoFactorEnabled || typeof password !== 'string') throw new RepositoryError(400, 'Não foi possível iniciar a configuração.');
      accepted(await auth.api.verifyPassword({ body: { password }, headers, asResponse: true }));
      if (!await reserve(pending, session.id, 300_000)) throw new RepositoryError(409, 'Já existe uma configuração em andamento. Aguarde cinco minutos para reiniciar.');
      const response = await auth.api.enableTwoFactor({ headers, body: { password, method: 'totp' }, asResponse: true });
      if (!response.ok) await internalAdapter.deleteVerificationByIdentifier(pending);
      return result({ uri: (await accepted(response).json()).totpURI });
    }
    if (action === 'confirm') {
      const marker = await internalAdapter.findVerificationValue(pending);
      if (user.twoFactorEnabled || factor !== 'totp' || marker?.value !== session.id || marker.expiresAt <= new Date()) {
        throw new RepositoryError(403, 'Configuração expirada ou indisponível.');
      }
      const value = factorCode(factor, code);
      const response = accepted(await auth.api.verifyTOTP({ headers, body: { code: value }, asResponse: true }));
      await spendTotp(user.id, value);
      await internalAdapter.deleteVerificationByIdentifier(pending);
      const { backupCodes } = await auth.api.viewBackupCodes({ body: { userId: user.id } });
      return result({ backupCodes }, response);
    }
    if ((action !== 'disable' && action !== 'regenerate') || !user.twoFactorEnabled || typeof password !== 'string') {
      throw new RepositoryError(400, 'Operação indisponível.');
    }
    await verifyAccountProof(headers, user.id, true, body);
    if (action === 'disable') {
      const response = accepted(await auth.api.disableTwoFactor({ headers, body: { password }, asResponse: true }));
      return result({ success: true }, response);
    }
    const response = accepted(await auth.api.generateBackupCodes({ headers, body: { password }, asResponse: true }));
    return result({ backupCodes: (await response.json()).backupCodes });
  } catch (error) { return errorResponse(error); }
}
