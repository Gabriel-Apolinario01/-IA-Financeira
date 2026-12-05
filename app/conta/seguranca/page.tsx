import { notFound } from 'next/navigation';
import SecurityPanel from '../../../components/security-panel';

export const dynamic = 'force-dynamic';
export const metadata = { referrer: 'no-referrer' as const, robots: { index: false } };

export default function Page() {
  if (process.env.AZURE_AUTH_MODE !== 'email') notFound();
  return <SecurityPanel />;
}
