import { headers } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Brand } from '../../../components/finpilot/ui';
import { PairOwner } from '../../../components/finpilot/pair-owner';
import { pairingSession, pairingWindow } from '../../../lib/local-pairing-session';
import { RepositoryError } from '../../../lib/repository';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Vincular conta local | FinPilot', referrer: 'no-referrer' as const, robots: { index: false, follow: false } };

export default async function Page() {
  const requestHeaders = await headers();
  let generation;
  let message;
  try {
    const { store } = pairingWindow(requestHeaders);
    generation = (await pairingSession(requestHeaders, store, null)).generation;
  } catch (error) {
    if (error instanceof RepositoryError && (error.status === 404 || error.status === 403)) notFound();
    message = error instanceof RepositoryError ? error.message : 'Não foi possível consultar a sessão. Confira o terminal.';
  }

  return <main className="fp-public fp-auth fp-email" style={{ display: 'grid', placeItems: 'center', padding: '1rem' }}>
    <section className="login-card" style={{ width: 'min(100%, 30rem)' }}>
      <Brand small />
      <h1>Vincular conta local</h1>
      {generation ? <PairOwner generation={generation} /> : <>
        <p className="login-card-copy">{message}</p>
        <p>Use a conta escolhida no terminal e conclua o segundo fator, se solicitado. Depois volte a esta aba e atualize a página.</p>
        <Link href="/login" prefetch={false} target="_blank" rel="noopener noreferrer" className="button primary login-submit">Entrar em outra aba</Link>
      </>}
    </section>
  </main>;
}
