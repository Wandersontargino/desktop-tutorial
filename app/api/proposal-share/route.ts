import {env} from 'cloudflare:workers';
import {getSessionUser} from '@/lib/owner-session';
import {hasAdminAccess} from '@/lib/owner-session';
import {proposalShareSchema} from '@/lib/validation';
import {createShare,getShare,listShares,setShareEnabled,ShareFailure} from '@/lib/proposal-share-server';
import type {ImportDB} from '@/lib/bill-import-server';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
async function adminUser(request:Request){
 const user=await getSessionUser(request);if(!user)return {error:Response.json({error:'Entre com sua conta para gerenciar o link da proposta.'},{status:401,headers})};
 if(!await hasAdminAccess(request))return {error:Response.json({error:'Desbloqueie a área de administrador com o PIN.'},{status:403,headers})};
 return {user};
}
export async function GET(request:Request){
 const {user,error}=await adminUser(request);if(error)return error;
 try{
  if(!env.DB)throw new Error('DB indisponível');
  const db=env.DB as unknown as ImportDB,proposalId=new URL(request.url).searchParams.get('proposalId');
  if(proposalId)return Response.json({share:await getShare(db,user!.userId,proposalId)},{headers});
  return Response.json({shares:await listShares(db,user!.userId)},{headers});
 }catch(e){return Response.json({error:e instanceof ShareFailure?e.message:'Não foi possível carregar os links das propostas.'},{status:e instanceof ShareFailure?e.status:503,headers});}
}
export async function POST(request:Request){
 const {user,error}=await adminUser(request);if(error)return error;
 const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)return Response.json({error:'Origem não permitida.'},{status:403,headers});
 try{
  const raw=await request.text();if(raw.length>65536)return Response.json({error:'Dados muito grandes.'},{status:413,headers});
  let body:unknown;try{body=JSON.parse(raw);}catch{return Response.json({error:'JSON inválido.'},{status:400,headers});}
  const parsed=proposalShareSchema.safeParse(body);
  if(!parsed.success)return Response.json({error:parsed.error.issues.map(i=>`${i.path.join('.')}: ${i.message}`).join(' • ')},{status:400,headers});
  if(!env.DB)throw new Error('DB indisponível');
  const db=env.DB as unknown as ImportDB,{proposalId,action,expiresInDays}=parsed.data;
  if(action==='create'||action==='regenerate'){
   const {token,share}=await createShare(db,user!.userId,proposalId,expiresInDays??null);
   return Response.json({share,url:`${new URL(request.url).origin}/p/${token}`},{headers});
  }
  const {share,token}=await setShareEnabled(db,user!.userId,proposalId,action==='enable');
  // Reativar gera um token novo: a URL precisa voltar ao painel.
  if(action==='enable')return Response.json({share,url:`${new URL(request.url).origin}/p/${token}`},{headers});
  return Response.json({share},{headers});
 }catch(e){return Response.json({error:e instanceof ShareFailure?e.message:'Não foi possível atualizar o link da proposta.'},{status:e instanceof ShareFailure?e.status:503,headers});}
}
