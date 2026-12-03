import { createEmailAuth } from './auth-config.mjs';
import { azurePostgresPool } from './azure-postgres';

let instance: ReturnType<typeof createEmailAuth> | undefined;
export function getAuth() {
  if (process.env.AZURE_AUTH_MODE !== 'email') throw new Error('Login por e-mail desativado.');
  return instance ??= createEmailAuth(azurePostgresPool());
}

export async function confirmSignOut(headers: Headers): Promise<void> {
  // Better Auth can clear the cookie even when its database deletion failed.
  if (await getAuth().api.getSession({ headers, query: { disableRefresh: true } })) {
    throw new Error('Falha ao confirmar o encerramento da sessão.');
  }
}
