import { getSessionUser, listSecurityEvents } from '@/lib/owner-session';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

// Alertas de acesso (achados 5 e 7 da auditoria de 2026-12-12): eventos
// recentes de segurança do acesso do dono — bloqueios, desbloqueios de
// emergência, recuperações por bootstrap, trocas de credencial e
// revogações de sessões. Exige a sessão de login; nunca expõe IP em
// claro, segredo ou dado de cliente.
export async function GET(request: Request) {
  const user = await getSessionUser(request);
  if (!user) return Response.json({ error: 'Entre com sua conta para ver os alertas.' }, { status: 401, headers });
  try {
    return Response.json({ events: await listSecurityEvents(20) }, { headers });
  } catch {
    return Response.json({ error: 'Não foi possível carregar os alertas.' }, { status: 503, headers });
  }
}
