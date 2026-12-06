import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getOwnerUser } from '@/app/owner-auth';
import { initializeOwnerGate } from '@/lib/owner-session';
import { safeReturnPath } from '@/lib/owner-auth';
import LoginForm from './login-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Acesso · CoopSun', robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ return_to?: string }> }) {
  const { return_to } = await searchParams;
  const returnTo = safeReturnPath(return_to || '/');
  const user = await getOwnerUser();
  if (user) redirect(returnTo);
  let configured = false;
  try {
    configured = !!(await initializeOwnerGate());
  } catch {
    configured = false;
  }
  return (
    <main className="login-shell">
      <LoginForm configured={configured} returnTo={returnTo} />
    </main>
  );
}
