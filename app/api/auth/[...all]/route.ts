import { createHmac } from 'node:crypto';
import { confirmSignOut, getAuth } from '../../../../lib/auth';
import { consumeAuthRates } from '../../../../lib/azure-postgres';
import { RepositoryError } from '../../../../lib/repository';
import { errorResponse, jsonBody, jsonResponse } from '../../_shared';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const endpoints = new Set(['sign-in/email', 'sign-up/email', 'sign-out', 'get-session', 'change-password']);

async function handle(request: Request) {
  try {
    if (process.env.AZURE_AUTH_MODE !== 'email') throw new RepositoryError(503, 'O acesso por e-mail ainda não está configurado.');
    const endpoint = new URL(request.url).pathname.replace(/^\/api\/auth\//, '');
    if (!endpoints.has(endpoint)) return jsonResponse({ error: 'Recurso indisponível.' }, 404);
    const method = endpoint === 'get-session' ? 'GET' : 'POST';
    if (request.method !== method) return jsonResponse({ error: 'Método indisponível.' }, 405, { allow: method });
    const auth = getAuth();
    let forwarded = request;
    if (request.method === 'POST') {
      const body = await jsonBody(request, 4_096);
      if (endpoint === 'change-password') body.revokeOtherSessions = true;
      if (endpoint === 'sign-up/email' && (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 80)) {
        throw new RepositoryError(400, 'Informe um nome com até 80 caracteres.');
      }
      if (endpoint === 'sign-in/email' || endpoint === 'sign-up/email') {
        if (typeof body.email !== 'string' || body.email.length > 254) throw new RepositoryError(400, 'Informe um e-mail válido.');
        body.email = body.email.trim().toLowerCase();
        const identity = createHmac('sha256', process.env.BETTER_AUTH_SECRET!).update(body.email as string).digest('hex');
        await consumeAuthRates(identity);
      }
      const headers = new Headers(request.headers);
      headers.delete('content-length');
      forwarded = new Request(request.url, { method: 'POST', headers, body: JSON.stringify(body) });
    }
    const response = await auth.handler(forwarded);
    if (response.status >= 500) return jsonResponse({ error: 'O acesso está indisponível. Tente novamente.' }, 503);
    const headers = new Headers();
    for (const cookie of response.headers.getSetCookie()) headers.append('set-cookie', cookie);
    if (!response.ok) {
      const retry = response.headers.get('retry-after');
      if (retry) headers.set('retry-after', retry);
      return jsonResponse({ error: 'Não foi possível concluir a autenticação.' }, response.status, headers);
    }
    if (endpoint === 'sign-out') await confirmSignOut(request.headers);
    if (endpoint === 'get-session') {
      const data = await response.json();
      return jsonResponse(data ? { user: { id: data.user.id, name: data.user.name }, session: { expiresAt: data.session.expiresAt } } : null, 200, headers);
    }
    return jsonResponse({ success: true }, 200, headers);
  } catch (error) { return errorResponse(error); }
}
export const GET = handle;
export const POST = handle;
