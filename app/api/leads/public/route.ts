import {env} from 'cloudflare:workers';
import {handlePublicLeadSignup} from '@/lib/public-lead';
import {hashIp} from '@/lib/privacy-hash';
import type {ImportDB} from '@/lib/bill-import-server';
export const dynamic='force-dynamic';
// Cadastro público de lead ("Cadastre-se") — captura, não conta de usuário.
// Sem token: o navegador nunca segura o segredo de intake. O ownerId vem do
// ambiente do servidor (COOPSUN_LEAD_INTAKE_OWNER_ID, o mesmo do intake por
// token); sem ele ou sem o D1, a rota responde 503 e nada é gravado.
// Validação, honeypot e rate limit vivem em lib/public-lead.ts (testável sem
// o worker); aqui só entram env, IP e corpo.
export async function POST(request:Request){
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 const config=env as unknown as Record<string,unknown>;
 const ownerId=typeof config.COOPSUN_LEAD_INTAKE_OWNER_ID==='string'?config.COOPSUN_LEAD_INTAKE_OWNER_ID:'';
 if(!ownerId||!env.DB)return Response.json({error:'Cadastro indisponível no momento.'},{status:503,headers});
 const ip=request.headers.get('cf-connecting-ip')||request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()||'desconhecido';
 const hashSecret=typeof config.COUPSUN_HASH_SECRET==='string'?config.COUPSUN_HASH_SECRET:'';
 const ipHash=await hashIp(ip,hashSecret);
 if(Number(request.headers.get('content-length')||0)>65536)return Response.json({error:'Dados muito grandes.'},{status:413,headers});
 let body:unknown;
 try{
  const raw=await request.text();if(raw.length>65536)return Response.json({error:'Dados muito grandes.'},{status:413,headers});
  body=JSON.parse(raw);
 }catch{return Response.json({error:'JSON inválido.'},{status:400,headers});}
 const result=await handlePublicLeadSignup({db:env.DB as unknown as ImportDB,ownerId,ipHash,body});
 return Response.json(result.body,{status:result.status,headers});
}
