import {env} from 'cloudflare:workers';
import type {ImportDB} from '@/lib/bill-import-server';
import {readWhatsAppConfig} from '@/lib/whatsapp/config';
import {handlePost,handleVerification} from '@/lib/whatsapp/webhook';
export const dynamic='force-dynamic';
// Webhook da WhatsApp Cloud API oficial (Meta). GET verifica a assinatura da
// assinatura do webhook (hub.challenge); POST recebe mensagens e status.
// A lógica vive em lib/whatsapp/webhook.ts (testável sem Workers); esta rota
// só traduz HTTP <-> domínio. O processamento é síncrono e enxuto (poucas
// consultas ao D1 e no máximo um envio), dentro do orçamento da Meta; a
// deduplicação por wamid torna reenvios inofensivos.
const MAX_BODY_BYTES=262144;
export async function GET(request:Request){
 const config=readWhatsAppConfig(env as unknown as Record<string,unknown>);
 const result=handleVerification(new URL(request.url).searchParams,config);
 return new Response(result.body,{status:result.status,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
export async function POST(request:Request){
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 const config=readWhatsAppConfig(env as unknown as Record<string,unknown>);
 // Sem banco não há como registrar nem deduplicar: 503 faz a Meta reenviar
 // depois, em vez de perder o evento em silêncio.
 if(!env.DB)return Response.json({error:'Integração de WhatsApp indisponível no momento.'},{status:503,headers});
 const db=env.DB as unknown as ImportDB;
 if(Number(request.headers.get('content-length')||0)>MAX_BODY_BYTES)return Response.json({error:'Dados muito grandes.'},{status:413,headers});
 const rawBody=await request.text();
 if(rawBody.length>MAX_BODY_BYTES)return Response.json({error:'Dados muito grandes.'},{status:413,headers});
 const result=await handlePost(db,config,rawBody,request.headers.get('x-hub-signature-256'));
 if(result.status===401)return Response.json({error:'Assinatura inválida.'},{status:401,headers});
 if(result.status===503)return Response.json({error:'Integração de WhatsApp não configurada no servidor.'},{status:503,headers});
 return Response.json({ok:true},{status:200,headers});
}
