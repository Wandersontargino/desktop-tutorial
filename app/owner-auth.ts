import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/owner-session';
import { loginPath, type OwnerUser } from '@/lib/owner-auth';

export type { OwnerUser };
export { loginPath };

// Identidade do dono a partir do cookie de sessão (12h), para Server Components.
export async function getOwnerUser(): Promise<OwnerUser | null> {
  const requestHeaders = await headers();
  const request = new Request('https://app.local/', {
    headers: { cookie: requestHeaders.get('cookie') || '' },
  });
  return getSessionUser(request);
}

export async function requireOwnerUser(returnTo: string): Promise<OwnerUser> {
  const user = await getOwnerUser();
  if (user) return user;
  redirect(loginPath(returnTo));
}
