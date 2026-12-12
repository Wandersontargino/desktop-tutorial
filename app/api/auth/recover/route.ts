import { clientIpFromHeaders, recoverOwnerPin } from '@/lib/owner-session';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

// Recuperação por bootstrap (achado 7 da auditoria de 2026-12-12): caminho
// explícito para recuperar um acesso existente a partir do bootstrap de
// ambiente, com a prova do segredo de configuração (COOPSUN_SETUP_SECRET)
// e um id de bootstrap novo a cada recuperação. Nenhuma leitura (GET de
// status, login) dispara recuperação. Sem bootstrap configurado ou sem a
// prova, a resposta é genérica.
export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return Response.json({ error: 'Origem não permitida.' }, { status: 403, headers });
  }
  try {
    const raw = await request.text();
    if (raw.length > 1000) return Response.json({ error: 'Requisição inválida.' }, { status: 400, headers });
    const { setupSecret } = JSON.parse(raw);
    const result = await recoverOwnerPin(setupSecret, clientIpFromHeaders(request.headers));
    if (!result.ok) return Response.json({ error: result.error }, { status: result.status, headers });
    return Response.json(
      {
        recovered: true,
        message: 'Acesso recuperado. Entre com a credencial do bootstrap, troque o PIN em Configurações e remova a variável de bootstrap do ambiente.',
      },
      { headers },
    );
  } catch {
    return Response.json({ error: 'Não foi possível recuperar o acesso. Os dados permanecem protegidos.' }, { status: 503, headers });
  }
}
