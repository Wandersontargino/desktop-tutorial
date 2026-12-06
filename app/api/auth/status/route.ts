import { ownerAuthStatus } from '@/lib/owner-session';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

export async function GET(request: Request) {
  try {
    return Response.json(await ownerAuthStatus(request), { headers });
  } catch {
    return Response.json({ configured: false, authenticated: false, adminUnlocked: false, lockedUntil: 0 }, { status: 503, headers });
  }
}
