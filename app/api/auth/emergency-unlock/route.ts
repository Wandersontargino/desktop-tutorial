import { clientIpFromHeaders, emergencyUnlockOwner } from '@/lib/owner-session';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

// Desbloqueio de emergência (achado 5 da auditoria de 2026-12-12): quando
// o bloqueio global impede o dono de entrar, esta rota libera o bloqueio
// com o segredo de configuração do servidor (COOPSUN_SETUP_SECRET) — sem
// criar sessão. Sem o segredo, a resposta é genérica e conta no limite
// por IP, como no login.
export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return Response.json({ error: 'Origem não permitida.' }, { status: 403, headers });
  }
  try {
    const raw = await request.text();
    if (raw.length > 1000) return Response.json({ error: 'Requisição inválida.' }, { status: 400, headers });
    const { setupSecret } = JSON.parse(raw);
    const result = await emergencyUnlockOwner(setupSecret, clientIpFromHeaders(request.headers));
    if (!result.ok) return Response.json({ error: result.error }, { status: result.status, headers });
    return Response.json({ unlocked: true, message: 'Bloqueio liberado. Faça login com seu PIN ou senha.' }, { headers });
  } catch {
    return Response.json({ error: 'Não foi possível liberar o acesso. Os dados permanecem protegidos.' }, { status: 503, headers });
  }
}
