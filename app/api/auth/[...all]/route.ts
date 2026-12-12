import { createHmac } from 'node:crypto';
import { confirmSignOut, getAuth } from '../../../../lib/auth';
import { consumeAuthRates } from '../../../../lib/azure-postgres';
import { RepositoryError } from '../../../../lib/repository';
import { errorResponse, jsonBody, jsonResponse } from '../../_shared';
import { emailFlowsAvailable } from '../../../../lib/transactional-email.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const endpoints = new Set(['sign-in/email', 'sign-up/email', 'sign-out', 'get-session', 'change-password']);
const emailEndpoints = new Set(['request-password-reset', 'reset-password', 'send-verification-email', 'verify-email']);

async function handle(request: Request) {
  try {
    if (process.env.AZURE_AUTH_MODE !== 'email') throw new RepositoryError(503, 'O acesso por e-mail ainda não está configurado.');
    const url = new URL(request.url);
    const endpoint = url.pathname.replace(/^\/api\/auth\//, '');
    const emailAction = emailEndpoints.has(endpoint);
    if (!endpoints.has(endpoint) && !(emailAction && emailFlowsAvailable())) return jsonResponse({ error: 'Recurso indisponível.' }, 404);
    if (emailAction && url.search) return jsonResponse({ error: 'Parâmetros inválidos.' }, 400);
    const method = endpoint === 'get-session' ? 'GET' : 'POST';
    if (request.method !== method) return jsonResponse({ error: 'Método indisponível.' }, 405, { allow: method });
    const auth = getAuth();
    let forwarded = request;
    if (request.method === 'POST') {
      const body = await jsonBody(request, 4_096);
      if ('emailVerified' in body || 'twoFactorEnabled' in body || 'trustDevice' in body) return jsonResponse({ error: 'Campo indisponível.' }, 400);
      if ((emailAction || emailFlowsAvailable()) && ('callbackURL' in body || 'redirectTo' in body)) {
        return jsonResponse({ error: 'Redirecionamento indisponível.' }, 400);
      }
      if (endpoint === 'change-password') {
        if (auth.options.emailAndPassword.requireEmailVerification) {
          const session = await auth.api.getSession({ headers: request.headers });
          if (session && !session.user.emailVerified) return jsonResponse({ error: 'Confirme seu e-mail para continuar.' }, 403);
        }
        body.revokeOtherSessions = true;
      }
      if (endpoint === 'sign-up/email' && (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 80)) {
        throw new RepositoryError(400, 'Informe um nome com até 80 caracteres.');
      }
      if (endpoint === 'sign-in/email' || endpoint === 'sign-up/email' || endpoint === 'request-password-reset' || endpoint === 'send-verification-email') {
        if (typeof body.email !== 'string' || body.email.length > 254) throw new RepositoryError(400, 'Informe um e-mail válido.');
        body.email = body.email.trim().toLowerCase();
        const identity = createHmac('sha256', process.env.BETTER_AUTH_SECRET!).update(body.email as string).digest('hex');
        await consumeAuthRates(identity, emailAction);
      }
      const headers = new Headers(request.headers);
      if (endpoint === 'sign-in/email') headers.delete('cookie');
      headers.delete('content-length');
      if (emailAction) headers.delete('cookie');
      if (endpoint === 'verify-email') {
        if (typeof body.token !== 'string' || !body.token) return jsonResponse({ error: 'Link inválido.' }, 400);
        // Native GET exists only inside the server. The browser submits the fragment via POST.
        url.searchParams.set('token', body.token);
        forwarded = new Request(url, { headers });
      } else forwarded = new Request(request.url, { method: 'POST', headers, body: JSON.stringify(body) });
    }
    const start = performance.now();
    const response = await auth.handler(forwarded);
    if (endpoint === 'request-password-reset' && response.ok) {
      const remaining = 500 - (performance.now() - start);
      if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining));
    }
    if (response.status >= 500) return jsonResponse({ error: 'O acesso está indisponível. Tente novamente.' }, 503);
    const headers = new Headers();
    for (const cookie of response.headers.getSetCookie()) headers.append('set-cookie', cookie);
    if (!response.ok) {
      const retry = response.headers.get('retry-after');
      if (retry) headers.set('retry-after', retry);
      return jsonResponse({ error: 'Não foi possível concluir a autenticação.' }, response.status, headers);
    }
    if (endpoint === 'sign-out') await confirmSignOut(request.headers);
    if (endpoint === 'sign-in/email' && (await response.json()).twoFactorRedirect === true) {
      return jsonResponse({ secondFactorRequired: true }, 200, headers);
    }
    if (endpoint === 'get-session') {
      const data = await response.json();
      if (data && auth.options.emailAndPassword.requireEmailVerification && !data.user.emailVerified) {
        return jsonResponse({ error: 'Confirme seu e-mail para continuar.' }, 403, headers);
      }
      return jsonResponse(data ? { user: { id: data.user.id, name: data.user.name,
        ...(emailFlowsAvailable() && { emailVerified: data.user.emailVerified }) }, session: { expiresAt: data.session.expiresAt } } : null, 200, headers);
    }
    return jsonResponse({ success: true }, 200, headers);
  } catch (error) { return errorResponse(error); }
}
export const GET = handle;
export const POST = handle;
