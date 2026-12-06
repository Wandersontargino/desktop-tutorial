import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {hasAdminAccess} from '@/lib/admin-access';
import {crmTaskCreateSchema,crmTaskUpdateSchema} from '@/lib/validation';
import {listTasks,createTask,setTaskCompleted,CrmFailure} from '@/lib/crm-server';
import type {ImportDB} from '@/lib/bill-import-server';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
async function adminUser(request:Request){
 const user=await getChatGPTUser();if(!user)return {error:Response.json({error:'Entre com sua conta para ver as tarefas.'},{status:401,headers})};
 if(!await hasAdminAccess(request,user.userId))return {error:Response.json({error:'Desbloqueie a área de administrador com o PIN.'},{status:403,headers})};
 return {user};
}
function fail(e:unknown){return Response.json({error:e instanceof CrmFailure?e.message:'Não foi possível processar as tarefas.'},{status:e instanceof CrmFailure?e.status:503,headers});}
export async function GET(request:Request){
 const {user,error}=await adminUser(request);if(error)return error;
 try{
  if(!env.DB)throw new Error('DB indisponível');
  const proposalId=new URL(request.url).searchParams.get('proposalId')||undefined;
  return Response.json({tasks:await listTasks(env.DB as unknown as ImportDB,user!.userId,proposalId)},{headers});
 }catch(e){return fail(e);}
}
export async function POST(request:Request){
 const {user,error}=await adminUser(request);if(error)return error;
 const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)return Response.json({error:'Origem não permitida.'},{status:403,headers});
 try{
  const raw=await request.text();if(raw.length>65536)return Response.json({error:'Dados muito grandes.'},{status:413,headers});
  let body:unknown;try{body=JSON.parse(raw);}catch{return Response.json({error:'JSON inválido.'},{status:400,headers});}
  const parsed=crmTaskCreateSchema.safeParse(body);
  if(!parsed.success)return Response.json({error:parsed.error.issues.map(i=>`${i.path.join('.')}: ${i.message}`).join(' • ')},{status:400,headers});
  if(!env.DB)throw new Error('DB indisponível');
  return Response.json({task:await createTask(env.DB as unknown as ImportDB,user!.userId,parsed.data)},{status:201,headers});
 }catch(e){return fail(e);}
}
export async function PATCH(request:Request){
 const {user,error}=await adminUser(request);if(error)return error;
 const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)return Response.json({error:'Origem não permitida.'},{status:403,headers});
 try{
  const raw=await request.text();if(raw.length>65536)return Response.json({error:'Dados muito grandes.'},{status:413,headers});
  let body:unknown;try{body=JSON.parse(raw);}catch{return Response.json({error:'JSON inválido.'},{status:400,headers});}
  const parsed=crmTaskUpdateSchema.safeParse(body);
  if(!parsed.success)return Response.json({error:parsed.error.issues.map(i=>`${i.path.join('.')}: ${i.message}`).join(' • ')},{status:400,headers});
  if(!env.DB)throw new Error('DB indisponível');
  return Response.json({task:await setTaskCompleted(env.DB as unknown as ImportDB,user!.userId,parsed.data.id,parsed.data.completed)},{headers});
 }catch(e){return fail(e);}
}
