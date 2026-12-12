import {
  ADMIN_COOKIE,
  SESSION_COOKIE,
  getSessionUser,
  listOwnerSessions,
  revokeOwnerSessions,
  sessionCookie,
  type RevokeSessionsMode,
} from '@/lib/owner-session';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

// Tela de sessões (achado 6 da auditoria de 2026-12-12): lista as sessões
// de login ativas do dono e permite encerrar uma, as outras ou todas.
// Exige a sessão de login; "encerrar todas" derruba também a atual e
// limpa os cookies neste navegador.
export async function GET(request: Request) {
  const user = await getSessionUser(request);
  if (!user) return Response.json({ error: 'Entre com sua conta para ver as sessões.' }, { status: 401, headers });
  try {
    return Response.json({ sessions: await listOwnerSessions(request) }, { headers });
  } catch {
    return Response.json({ error: 'Não foi possível carregar as sessões.' }, { status: 503, headers });
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user) return Response.json({ error: 'Entre com sua conta para encerrar sessões.' }, { status: 401, headers });
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return Response.json({ error: 'Origem não permitida.' }, { status: 403, headers });
  }
  try {
    const raw = await request.text();
    if (raw.length > 1000) return Response.json({ error: 'Requisição inválida.' }, { status: 400, headers });
    const { action, sessionId } = JSON.parse(raw);
    const mode: RevokeSessionsMode | null =
      action === 'revoke-all' ? 'all' : action === 'revoke-others' ? 'others' : action === 'revoke' ? 'one' : null;
    if (!mode) return Response.json({ error: 'Ação inválida.' }, { status: 400, headers });
    if (mode === 'one' && (typeof sessionId !== 'string' || sessionId.length === 0)) {
      return Response.json({ error: 'Informe a sessão.' }, { status: 400, headers });
    }
    const result = await revokeOwnerSessions(request, mode, sessionId);
    if (!result.ok) return Response.json({ error: 'Não foi possível encerrar. Tente novamente.' }, { status: 409, headers });
    if (mode === 'all') {
      const responseHeaders = new Headers(headers);
      responseHeaders.append('Set-Cookie', sessionCookie(SESSION_COOKIE, '', 0, request));
      responseHeaders.append('Set-Cookie', sessionCookie(ADMIN_COOKIE, '', 0, request));
      return Response.json({ revoked: result.revoked }, { headers: responseHeaders });
    }
    return Response.json({ revoked: result.revoked }, { headers });
  } catch {
    return Response.json({ error: 'Não foi possível encerrar as sessões.' }, { status: 503, headers });
  }
}
