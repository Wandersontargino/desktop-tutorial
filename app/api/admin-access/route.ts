import {
  ADMIN_COOKIE,
  ADMIN_SESSION_MS,
  attemptAdminUnlock,
  changeOwnerPin,
  clientIpFromHeaders,
  getSessionUser,
  lockAdminSession,
  ownerAuthStatus,
  sessionCookie,
} from '@/lib/owner-session';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

// Desbloqueio interno (apresentação protegida). Exige sessão de login ativa;
// a configuração inicial do PIN acontece em /login (primeiro acesso).
export async function GET(request: Request) {
  const user = await getSessionUser(request);
  if (!user) return Response.json({ configured: false, unlocked: false }, { status: 401, headers });
  try {
    const status = await ownerAuthStatus(request);
    return Response.json({ configured: status.configured, unlocked: status.adminUnlocked, lockedUntil: status.lockedUntil }, { headers });
  } catch {
    return Response.json({ error: 'Não foi possível verificar a proteção. A área interna permanece bloqueada.' }, { status: 503, headers });
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user) return Response.json({ error: 'Faça login para acessar a área interna.' }, { status: 401, headers });
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return Response.json({ error: 'Origem não permitida.' }, { status: 403, headers });
  }
  try {
    const raw = await request.text();
    if (raw.length > 1000) return Response.json({ error: 'Requisição inválida.' }, { status: 400, headers });
    const { action, pin, newPin, confirmation } = JSON.parse(raw);
    if (action === 'lock') {
      if (!(await lockAdminSession(request))) return Response.json({ error: 'Tente bloquear novamente.' }, { status: 409, headers });
      return Response.json({ configured: true, unlocked: false }, { headers: { ...headers, 'Set-Cookie': sessionCookie(ADMIN_COOKIE, '', 0, request) } });
    }
    if (action === 'change-pin') {
      // Erro próprio da troca: depois da correção em changeCredential, um
      // 503 aqui só acontece ANTES da troca ser gravada — a credencial
      // atual continua valendo. A mensagem diz isso, em vez do genérico
      // "não foi possível acessar a área interna", que fazia o dono achar
      // que a troca tinha falhado mesmo quando o novo PIN já estava valendo.
      try {
        const changed = await changeOwnerPin(request, pin, newPin, confirmation, clientIpFromHeaders(request.headers));
        if (!changed.ok) return Response.json({ error: changed.error }, { status: changed.status, headers });
        return Response.json({ configured: true, changed: true }, { headers });
      } catch {
        return Response.json(
          { error: 'Não foi possível concluir a troca agora. Sua credencial atual continua valendo — aguarde alguns instantes e tente novamente.' },
          { status: 503, headers },
        );
      }
    }
    if (action !== 'unlock') return Response.json({ error: 'Ação inválida.' }, { status: 400, headers });
    const result = await attemptAdminUnlock(pin, clientIpFromHeaders(request.headers));
    if (!result.ok) return Response.json({ error: result.error }, { status: result.status, headers });
    return Response.json(
      { configured: true, unlocked: true, expiresAt: Date.now() + ADMIN_SESSION_MS },
      { headers: { ...headers, 'Set-Cookie': sessionCookie(ADMIN_COOKIE, result.adminToken, ADMIN_SESSION_MS / 1000, request) } },
    );
  } catch {
    return Response.json({ error: 'Não foi possível acessar a área interna. Os dados permanecem protegidos.' }, { status: 503, headers });
  }
}
