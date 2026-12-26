import { finpilotEnv } from './finpilot-env.mjs';
import { randomUUID } from 'node:crypto';
import { getAuth } from './auth';
import { azurePostgresPool } from './azure-postgres';
import { pairingSessionSql } from './local-pairing.mjs';
import { RepositoryError } from './repository';

export function pairingWindow(headers: Headers) {
  const { BETTER_AUTH_URL: origin, AZURE_AUTH_MODE } = process.env;
  const store = finpilotEnv('BANK_STORE_ID');
  if (AZURE_AUTH_MODE !== 'email' || finpilotEnv('BANK_PAIRING') !== '1' || finpilotEnv('BANK_PROFILE') !== 'personal'
    || finpilotEnv('BANK_PERSONAL_OWNER') !== '' || !origin || !/^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}$/.test(origin)
    || Number(origin.split(':').at(-1)) > 65535 || !store || !process.connected || !process.send) {
    throw new RepositoryError(404, 'Vinculação local indisponível.');
  }
  if (headers.get('host') !== new URL(origin).host) {
    throw new RepositoryError(403, 'Abra o endereço local indicado no terminal.');
  }
  return { store, origin };
}

export async function pairingSession(headers: Headers, store: string, generation: string | null) {
  const auth = getAuth();
  const session = await auth.api.getSession({ headers, query: { disableRefresh: true, disableCookieCache: true } });
  if (!session) throw new RepositoryError(401, 'Entre na sua conta para continuar.');
  if (auth.options.emailAndPassword.requireEmailVerification && !session.user.emailVerified) {
    throw new RepositoryError(403, 'Confirme seu e-mail para continuar.');
  }
  const { rows: [row] } = await azurePostgresPool().query<{
    session_id: string; owner_id: string; generation: string;
  }>(pairingSessionSql, [store, session.session.id, 'email:' + session.user.id, generation]);
  if (!row) throw new RepositoryError(409, 'Entre novamente na conta escolhida no terminal e atualize esta página.');
  return { session_id: row.session_id, owner_id: row.owner_id, generation: row.generation };
}

type Proof = Awaited<ReturnType<typeof pairingSession>> & { code: string; origin: string; store: string };

export function submitPairing(proof: Proof) {
  const id = randomUUID();
  return new Promise<string>(resolve => {
    function finish(status: string) {
      clearTimeout(timer);
      process.off('message', receive);
      process.off('disconnect', unavailable);
      resolve(status);
    }
    function unavailable() { finish('failed'); }
    function receive(message: { type?: string; id?: string; status?: string }) {
      if (message?.type === 'pair-result' && message.id === id) finish(message.status ?? 'failed');
    }
    const timer = setTimeout(unavailable, 12_000);
    process.on('message', receive);
    process.once('disconnect', unavailable);
    if (!process.send || !process.connected) return unavailable();
    process.send({ type: 'pair-owner', id, ...proof }, (error: Error | null) => { if (error) unavailable(); });
  });
}
