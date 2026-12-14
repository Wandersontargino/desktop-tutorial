import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getOwnerUser } from '@/app/owner-auth';
import { safeReturnPath } from '@/lib/owner-auth';
import LoginForm from './login-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Acesso · CoopSun', robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ return_to?: string }> }) {
  const { return_to } = await searchParams;
  const returnTo = safeReturnPath(return_to || '/app');
  const user = await getOwnerUser();
  if (user) redirect(returnTo);
  // Não consultar nem expor se o acesso já foi configurado: a tela é a mesma
  // para login e primeiro acesso (achado 2 da auditoria de 2026-12-12).
  return (
    <main className="login-shell">
      <LoginForm returnTo={returnTo} />
    </main>
  );
}
