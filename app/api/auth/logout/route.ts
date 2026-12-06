import { ADMIN_COOKIE, SESSION_COOKIE, endOwnerSession, sessionCookie } from '@/lib/owner-session';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return Response.json({ error: 'Origem não permitida.' }, { status: 403, headers });
  }
  try {
    await endOwnerSession(request);
  } catch {
    // Mesmo se a revogação falhar, os cookies são limpos neste navegador.
  }
  const responseHeaders = new Headers(headers);
  responseHeaders.append('Set-Cookie', sessionCookie(SESSION_COOKIE, '', 0, request));
  responseHeaders.append('Set-Cookie', sessionCookie(ADMIN_COOKIE, '', 0, request));
  return Response.json({ authenticated: false }, { headers: responseHeaders });
}
