import {
  ADMIN_COOKIE,
  ADMIN_SESSION_MS,
  SESSION_COOKIE,
  SESSION_MS,
  clientIpFromHeaders,
  sessionCookie,
  setupOwnerPin,
} from '@/lib/owner-session';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

// Primeiro acesso: o dono define a credencial com o segredo de bootstrap
// do ambiente (COOPSUN_SETUP_SECRET). Só funciona enquanto não há gate.
export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return Response.json({ error: 'Origem não permitida.' }, { status: 403, headers });
  }
  try {
    const raw = await request.text();
    if (raw.length > 1000) return Response.json({ error: 'Requisição inválida.' }, { status: 400, headers });
    const { email, pin, confirmation, setupSecret } = JSON.parse(raw);
    const result = await setupOwnerPin(email, pin, confirmation, setupSecret, clientIpFromHeaders(request.headers));
    if (!result.ok) return Response.json({ error: result.error }, { status: result.status, headers });
    const responseHeaders = new Headers(headers);
    responseHeaders.append('Set-Cookie', sessionCookie(SESSION_COOKIE, result.sessionToken, SESSION_MS / 1000, request));
    responseHeaders.append('Set-Cookie', sessionCookie(ADMIN_COOKIE, result.adminToken, ADMIN_SESSION_MS / 1000, request));
    return Response.json({ authenticated: true, configured: true, expiresAt: Date.now() + SESSION_MS }, { headers: responseHeaders });
  } catch {
    return Response.json({ error: 'Não foi possível configurar o acesso. Os dados permanecem protegidos.' }, { status: 503, headers });
  }
}
