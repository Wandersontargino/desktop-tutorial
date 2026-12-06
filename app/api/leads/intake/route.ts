import {env} from 'cloudflare:workers';
import {leadIntakeSchema} from '@/lib/validation';
import {normalizeLeadPayload} from '@/lib/lead-intake';
import {createLead,LeadFailure} from '@/lib/lead-intake-server';
import {tokenHash,equalHashes} from '@/lib/admin-pin';
import type {ImportDB} from '@/lib/bill-import-server';
export const dynamic='force-dynamic';
// Entrada automática de leads (simulador, quiz, Direct). Autenticação por token compartilhado
// configurado no ambiente do servidor: COOPSUN_LEAD_INTAKE_TOKEN (segredo) e
// COOPSUN_LEAD_INTAKE_OWNER_ID (ID da conta proprietária dos registros criados).
// Sem essas variáveis a rota responde 503 e nada é gravado.
export async function POST(request:Request){
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 const config=env as unknown as Record<string,unknown>;
 const expectedToken=typeof config.COOPSUN_LEAD_INTAKE_TOKEN==='string'?config.COOPSUN_LEAD_INTAKE_TOKEN:'';
 const ownerId=typeof config.COOPSUN_LEAD_INTAKE_OWNER_ID==='string'?config.COOPSUN_LEAD_INTAKE_OWNER_ID:'';
 if(!expectedToken||!ownerId)return Response.json({error:'Integração de leads não configurada no servidor.'},{status:503,headers});
 const authorization=request.headers.get('authorization')||'';
 const provided=request.headers.get('x-coopsun-lead-token')||(authorization.startsWith('Bearer ')?authorization.slice(7):'');
 if(!provided||!equalHashes(await tokenHash(provided),await tokenHash(expectedToken)))return Response.json({error:'Token de integração inválido.'},{status:401,headers});
 if(Number(request.headers.get('content-length')||0)>65536)return Response.json({error:'Dados muito grandes.'},{status:413,headers});
 try{
  const raw=await request.text();if(raw.length>65536)return Response.json({error:'Dados muito grandes.'},{status:413,headers});
  let body:unknown;try{body=JSON.parse(raw);}catch{return Response.json({error:'JSON inválido.'},{status:400,headers});}
  const parsed=leadIntakeSchema.safeParse(normalizeLeadPayload(body));
  if(!parsed.success)return Response.json({error:parsed.error.issues.map(i=>`${i.path.join('.')}: ${i.message}`).join(' • ')},{status:400,headers});
  if(!env.DB)throw new Error('DB indisponível');
  const result=await createLead(env.DB as unknown as ImportDB,ownerId,parsed.data);
  return Response.json({...result,crmStage:'novo',status:'Rascunho'},{status:result.replayed?200:201,headers});
 }catch(e){
  return Response.json({error:e instanceof LeadFailure?e.message:'Não foi possível registrar o lead. Tente novamente com o mesmo identificador externo.'},{status:e instanceof LeadFailure?e.status:503,headers});
 }
}
