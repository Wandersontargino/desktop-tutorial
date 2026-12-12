import { publicOwnerAuthStatus } from '@/lib/owner-session';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

export async function GET(request: Request) {
  try {
    // Sem sessão, o status não revela se o acesso já foi configurado.
    return Response.json(await publicOwnerAuthStatus(request), { headers });
  } catch {
    return Response.json({ authenticated: false, adminUnlocked: false }, { status: 503, headers });
  }
}
