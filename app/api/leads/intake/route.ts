import {env} from 'cloudflare:workers';
import {leadIntakeSchema} from '@/lib/validation';
import {normalizeLeadPayload} from '@/lib/lead-intake';
import {createLead,LeadFailure} from '@/lib/lead-intake-server';
import {tokenHash,equalHashes} from '@/lib/admin-pin';
import type {ImportDB} from '@/lib/bill-import-server';
export const dynamic='force-dynamic';
// Entrada automática de leads (simulador, quiz, Direct). Autenticação por token compartilhado
// configurado no ambiente do servidor: COOPSUN_LEAD_INTAKE_TOKEN (segredo longo e aleatório,
// mínimo 24 caracteres) e COOPSUN_LEAD_INTAKE_OWNER_ID (ID da conta proprietária dos registros).
// Sem essas variáveis a rota responde 503 e nada é gravado. Falhas repetidas de token
// bloqueiam o IP por 15 minutos (10 falhas na janela).
const MAX_FAILURES=10,WINDOW_MS=15*60*1000;
export async function POST(request:Request){
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 const config=env as unknown as Record<string,unknown>;
 const expectedToken=typeof config.COOPSUN_LEAD_INTAKE_TOKEN==='string'?config.COOPSUN_LEAD_INTAKE_TOKEN:'';
 const ownerId=typeof config.COOPSUN_LEAD_INTAKE_OWNER_ID==='string'?config.COOPSUN_LEAD_INTAKE_OWNER_ID:'';
 if(!expectedToken||expectedToken.length<24||!ownerId)return Response.json({error:'Integração de leads não configurada no servidor.'},{status:503,headers});
 if(!env.DB)return Response.json({error:'Integração de leads indisponível no momento.'},{status:503,headers});
 const db=env.DB as unknown as ImportDB;
 const ip=request.headers.get('cf-connecting-ip')||request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()||'desconhecido';
 const ipHash=await tokenHash(ip),now=new Date(),since=new Date(now.getTime()-WINDOW_MS).toISOString();
 try{
  const failures=await db.prepare('SELECT COUNT(*) AS n FROM intake_attempts WHERE ip_hash=? AND success=0 AND attempted_at>=?').bind(ipHash,since).first<{n:number}>();
  if((failures?.n||0)>=MAX_FAILURES)return Response.json({error:'Muitas tentativas inválidas. Tente novamente em alguns minutos.'},{status:429,headers});
 }catch{/* sem o contador, a autenticação continua obrigatória abaixo */}
 const authorization=request.headers.get('authorization')||'';
 const provided=request.headers.get('x-coopsun-lead-token')||(authorization.startsWith('Bearer ')?authorization.slice(7):'');
 const recordAttempt=async(success:boolean)=>{try{await db.prepare('INSERT INTO intake_attempts (id,ip_hash,success,attempted_at) VALUES (?,?,?,?)').bind(`attempt_${crypto.randomUUID()}`,ipHash,success?1:0,now.toISOString()).all();}catch{}};
 if(!provided||!equalHashes(await tokenHash(provided),await tokenHash(expectedToken))){await recordAttempt(false);return Response.json({error:'Token de integração inválido.'},{status:401,headers});}
 await recordAttempt(true);
 if(Number(request.headers.get('content-length')||0)>65536)return Response.json({error:'Dados muito grandes.'},{status:413,headers});
 try{
  const raw=await request.text();if(raw.length>65536)return Response.json({error:'Dados muito grandes.'},{status:413,headers});
  let body:unknown;try{body=JSON.parse(raw);}catch{return Response.json({error:'JSON inválido.'},{status:400,headers});}
  const parsed=leadIntakeSchema.safeParse(normalizeLeadPayload(body));
  if(!parsed.success)return Response.json({error:parsed.error.issues.map(i=>`${i.path.join('.')}: ${i.message}`).join(' • ')},{status:400,headers});
  const result=await createLead(db,ownerId,parsed.data);
  return Response.json(result,{status:result.replayed?200:201,headers});
 }catch(e){
  return Response.json({error:e instanceof LeadFailure?e.message:'Não foi possível registrar o lead. Tente novamente com o mesmo identificador externo.'},{status:e instanceof LeadFailure?e.status:503,headers});
 }
}
