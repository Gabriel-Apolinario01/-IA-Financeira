import { createHmac } from 'node:crypto';
import { getAuth } from '../../../lib/auth';
import { azurePostgresGateway } from '../../../lib/azure-postgres';
import { consumeRate, RepositoryError } from '../../../lib/repository';
import { errorResponse, jsonBody, jsonResponse } from '../_shared';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function emailAuth() {
  if (process.env.AZURE_AUTH_MODE !== 'email') throw new RepositoryError(404, 'Recurso indisponível.');
  return getAuth();
}

async function account(headers: Headers) {
  const auth = emailAuth();
  const current = await auth.api.getSession({ headers });
  if (!current) throw new RepositoryError(401, 'Entre novamente.');
  if (auth.options.emailAndPassword.requireEmailVerification && !current.user.emailVerified) {
    throw new RepositoryError(403, 'Confirme seu e-mail para continuar.');
  }
  return current;
}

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

function accepted(response: Response) {
  if (!response.ok) throw new RepositoryError(response.status >= 500 ? 503 : response.status,
    response.status === 429 ? 'Muitas tentativas. Aguarde antes de tentar novamente.' : 'Não foi possível confirmar esta operação.');
  return response;
}

function result(body: unknown, response?: Response) {
  const headers = new Headers();
  for (const cookie of response?.headers.getSetCookie() ?? []) headers.append('set-cookie', cookie);
  return jsonResponse(body, 200, headers);
}

// A native atomic reservation also binds enrollment to its initiating session.
async function reserve(identifier: string, value: string, milliseconds: number) {
  const { adapter, internalAdapter } = await emailAuth().$context;
  const old = await internalAdapter.findVerificationValue(identifier);
  if (old && old.expiresAt <= new Date()) {
    await adapter.deleteMany({ model: 'verification', where: [
      { field: 'id', value: old.id }, { field: 'expiresAt', operator: 'lte', value: new Date() },
    ] });
  }
  return internalAdapter.reserveVerificationValue({ identifier, value, expiresAt: new Date(Date.now() + milliseconds) });
}

async function spendTotp(owner: string, code: string) {
  const key = createHmac('sha256', process.env.BETTER_AUTH_SECRET!).update(owner + ':' + code).digest('hex');
  if (!await reserve('las-totp:' + key, 'used', 90_000)) throw new RepositoryError(409, 'Aguarde o próximo código do autenticador.');
}

export async function POST(request: Request) {
  try {
    const auth = emailAuth();
    const headers = request.headers;
    const body = await jsonBody(request, 4096);
    if ('trustDevice' in body || 'userId' in body) throw new RepositoryError(400, 'Campo indisponível.');
    const { action, password, code, factor } = body;
    const proof = () => {
      if (typeof code !== 'string' || (factor === 'backup' ? !/^[a-zA-Z0-9]{5}-[a-zA-Z0-9]{5}$/.test(code) :
        factor !== 'totp' || !/^\d{6}$/.test(code))) throw new RepositoryError(400, 'Confira o código informado.');
      return code;
    };
    if (action === 'challenge') {
      const value = proof();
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
      const value = proof();
      const response = accepted(await auth.api.verifyTOTP({ headers, body: { code: value }, asResponse: true }));
      await spendTotp(user.id, value);
      await internalAdapter.deleteVerificationByIdentifier(pending);
      const { backupCodes } = await auth.api.viewBackupCodes({ body: { userId: user.id } });
      return result({ backupCodes }, response);
    }
    if ((action !== 'disable' && action !== 'regenerate') || !user.twoFactorEnabled || typeof password !== 'string') {
      throw new RepositoryError(400, 'Operação indisponível.');
    }
    accepted(await auth.api.verifyPassword({ headers, body: { password }, asResponse: true }));
    const value = proof();
    if (factor === 'backup') accepted(await auth.api.verifyBackupCode({ headers, body: { code: value }, asResponse: true }));
    else {
      accepted(await auth.api.verifyTOTP({ headers, body: { code: value }, asResponse: true }));
      await spendTotp(user.id, value);
    }
    if (action === 'disable') {
      const response = accepted(await auth.api.disableTwoFactor({ headers, body: { password }, asResponse: true }));
      return result({ success: true }, response);
    }
    const response = accepted(await auth.api.generateBackupCodes({ headers, body: { password }, asResponse: true }));
    return result({ backupCodes: (await response.json()).backupCodes });
  } catch (error) { return errorResponse(error); }
}
