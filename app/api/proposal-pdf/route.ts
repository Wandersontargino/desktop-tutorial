import {env} from 'cloudflare:workers';
import {getSessionUser, hasAdminAccess} from '@/lib/owner-session';
import {publicProposalData, shareBlockReason, shareTokenHash, isShareToken, shareExpired} from '@/lib/proposal-share';
import {generateProposalPdf} from '@/lib/pdf/proposal-pdf';
import type {ImportDB} from '@/lib/bill-import-server';
import type {SolarInput} from '@/lib/solar';
export const dynamic = 'force-dynamic';
const headers = {'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'};
type Stored = {id: string; owner_id: string; kind: string; payload: string; created_at: string; updated_at: string};
type ShareRow = {token_hash: string; enabled: number; expires_at: string | null; updated_at: string; issued_at: string | null};

// Download do PDF da proposta (Integração 2). Somente o dono autenticado (com
// PIN administrativo, como nas demais rotas do dono) baixa; proposta de outra
// conta responde 404. Os números vêm de publicProposalData — a mesma fonte da
// página pública /p/{token} — e o PDF é regenerado a cada download, portanto
// reflete a proposta atual. O link público impresso no PDF só é aceito se o
// token conferir com o hash do link ativo (o token em claro não fica salvo).
export async function GET(request: Request) {
  const user = await getSessionUser(request);
  if (!user) return Response.json({error: 'Entre com sua conta para baixar o PDF da proposta.'}, {status: 401, headers});
  if (!await hasAdminAccess(request)) return Response.json({error: 'Desbloqueie a área de administrador com o PIN.'}, {status: 403, headers});
  try {
    if (!env.DB) throw new Error('DB indisponível');
    const db = env.DB as unknown as ImportDB;
    const url = new URL(request.url);
    const proposalId = url.searchParams.get('proposalId');
    if (!proposalId) return Response.json({error: 'Informe a proposta (proposalId).'}, {status: 400, headers});
    const proposal = await db.prepare("SELECT * FROM solar_records WHERE id=? AND owner_id=? AND kind='proposal'").bind(proposalId, user.userId).first<Stored>();
    if (!proposal) return Response.json({error: 'Proposta não encontrada nesta conta.'}, {status: 404, headers});
    const data = JSON.parse(proposal.payload) as SolarInput;
    const blocked = shareBlockReason(data);
    if (blocked) return Response.json({error: blocked}, {status: 409, headers});

    // Link público: só imprime se o token informado for o do link ativo.
    let publicUrl: string | null = null;
    const share = await db.prepare('SELECT token_hash,enabled,expires_at,updated_at,issued_at FROM proposal_shares WHERE owner_id=? AND proposal_id=?').bind(user.userId, proposalId).first<ShareRow>();
    const requested = url.searchParams.get('publicUrl') ?? '';
    const tokenMatch = requested.match(/\/p\/([a-f0-9]{64})$/);
    if (share && share.enabled === 1 && !shareExpired(share.expires_at) && tokenMatch && isShareToken(tokenMatch[1])
      && await shareTokenHash(tokenMatch[1]) === share.token_hash) {
      publicUrl = `${url.origin}/p/${tokenMatch[1]}`;
    }

    // Identidade pública da marca, como em resolveShare (sem padrões internos).
    const settings = await db.prepare("SELECT * FROM solar_records WHERE owner_id=? AND kind='settings' LIMIT 1").bind(user.userId).first<Stored>();
    const raw = settings ? JSON.parse(settings.payload) as Record<string, unknown> : {};
    const brand = {representative: String(raw.representative || ''), phone: String(raw.phone || ''), email: String(raw.email || '')};

    const code = `CS-${proposal.created_at.slice(0, 4)}-${proposal.id.replace(/^bill_/, '').replace(/-/g, '').slice(0, 8).toUpperCase()}`;
    // Emissão imutável (achado 14): a do link quando existe, senão a criação
    // da proposta — nunca a data do download.
    const bytes = await generateProposalPdf(publicProposalData(data), {publicUrl, code, brand, issuedAt: share?.issued_at ?? proposal.created_at});
    const shortId = proposal.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toLowerCase();
    return new Response(new Uint8Array(bytes), {
      headers: {
        ...headers,
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="proposta-coopsun-${shortId}.pdf"`,
        'Content-Length': String(bytes.length),
      },
    });
  } catch {
    return Response.json({error: 'Não foi possível gerar o PDF da proposta.'}, {status: 503, headers});
  }
}
