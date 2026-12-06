import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {hasAdminAccess} from '@/lib/admin-access';
import {crmStageSchema} from '@/lib/validation';
import {moveStage,CrmFailure} from '@/lib/crm-server';
import type {ImportDB} from '@/lib/bill-import-server';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
export async function POST(request:Request){
 const user=await getChatGPTUser();if(!user)return Response.json({error:'Entre com sua conta para mover a proposta.'},{status:401,headers});
 if(!await hasAdminAccess(request,user.userId))return Response.json({error:'Desbloqueie a área de administrador com o PIN.'},{status:403,headers});
 const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)return Response.json({error:'Origem não permitida.'},{status:403,headers});
 try{
  const raw=await request.text();if(raw.length>65536)return Response.json({error:'Dados muito grandes.'},{status:413,headers});
  let body:unknown;try{body=JSON.parse(raw);}catch{return Response.json({error:'JSON inválido.'},{status:400,headers});}
  const parsed=crmStageSchema.safeParse(body);
  if(!parsed.success)return Response.json({error:parsed.error.issues.map(i=>`${i.path.join('.')}: ${i.message}`).join(' • ')},{status:400,headers});
  if(!env.DB)throw new Error('DB indisponível');
  const result=await moveStage(env.DB as unknown as ImportDB,user.userId,parsed.data.proposalId,parsed.data.stage,parsed.data.revision);
  return Response.json(result,{headers});
 }catch(e){return Response.json({error:e instanceof CrmFailure?e.message:'Não foi possível mover a proposta no funil.'},{status:e instanceof CrmFailure?e.status:503,headers});}
}
