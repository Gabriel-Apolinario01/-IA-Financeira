import { createHmac } from 'node:crypto';
import { getAuth } from './auth';
import { RepositoryError } from './repository';

export function emailAuth() {
  if (process.env.AZURE_AUTH_MODE !== 'email') throw new RepositoryError(404, 'Recurso indisponível.');
  return getAuth();
}

export async function account(headers: Headers) {
  const auth = emailAuth();
  const current = await auth.api.getSession({ headers });
  if (!current) throw new RepositoryError(401, 'Entre novamente.');
  if (auth.options.emailAndPassword.requireEmailVerification && !current.user.emailVerified) {
    throw new RepositoryError(403, 'Confirme seu e-mail para continuar.');
  }
  return current;
}

export function accepted(response: Response) {
  if (!response.ok) throw new RepositoryError(response.status >= 500 ? 503 : response.status,
    response.status === 429 ? 'Muitas tentativas. Aguarde antes de tentar novamente.' : 'Não foi possível confirmar esta operação.');
  return response;
}

// A native atomic reservation also binds enrollment to its initiating session.
export async function reserve(identifier: string, value: string, milliseconds: number) {
  const { adapter, internalAdapter } = await emailAuth().$context;
  const old = await internalAdapter.findVerificationValue(identifier);
  if (old && old.expiresAt <= new Date()) {
    await adapter.deleteMany({ model: 'verification', where: [
      { field: 'id', value: old.id }, { field: 'expiresAt', operator: 'lte', value: new Date() },
    ] });
  }
  return internalAdapter.reserveVerificationValue({ identifier, value, expiresAt: new Date(Date.now() + milliseconds) });
}

export async function spendTotp(owner: string, code: string) {
  const key = createHmac('sha256', process.env.BETTER_AUTH_SECRET!).update(owner + ':' + code).digest('hex');
  if (!await reserve('las-totp:' + key, 'totp:' + owner, 90_000)) throw new RepositoryError(409, 'Aguarde o próximo código do autenticador.');
}

export function factorCode(factor: unknown, code: unknown) {
  if (typeof code !== 'string' || (factor === 'backup' ? !/^[a-zA-Z0-9]{5}-[a-zA-Z0-9]{5}$/.test(code) :
        factor !== 'totp' || !/^\d{6}$/.test(code))) throw new RepositoryError(400, 'Confira o código informado.');
  return code;
}

export async function verifyAccountProof(headers: Headers, owner: string, mfa: boolean, body: Record<string, unknown>) {
  const auth = emailAuth();
  const { password, factor, code } = body;
  if (typeof password !== 'string' || !password || password.length > 128) throw new RepositoryError(400, 'Informe sua senha atual.');
  accepted(await auth.api.verifyPassword({ headers, body: { password }, asResponse: true }));
  if (!mfa) return;
  const value = factorCode(factor, code);
  if (factor === 'backup') accepted(await auth.api.verifyBackupCode({ headers, body: { code: value }, asResponse: true }));
  else {
    accepted(await auth.api.verifyTOTP({ headers, body: { code: value }, asResponse: true }));
    await spendTotp(owner, value);
  }
}
