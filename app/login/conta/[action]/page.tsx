import { Brand } from '../../../../components/finpilot/ui';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import EmailActionForm, { type EmailAction } from '../../../../components/email-action-form';
import { emailFlowsAvailable } from '../../../../lib/transactional-email.mjs';

export const dynamic = 'force-dynamic';
export const metadata = { referrer: 'no-referrer' as const, robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  if (!['recuperar', 'redefinir', 'verificar', 'confirmar'].includes(action)) notFound();
  return <main className="fp-public fp-auth fp-email" style={{ display: 'grid', placeItems: 'center', padding: '1rem' }}>
    <section className="login-card" style={{ width: 'min(100%, 28rem)' }}>
    <Brand small />
    {process.env.AZURE_AUTH_MODE === 'email' && emailFlowsAvailable()
      ? <EmailActionForm action={action as EmailAction} key={action} />
      : <p>O serviço de e-mail está indisponível.</p>}
    <Link href="/login" className="text-link">Voltar ao login</Link>
  </section></main>;
}
