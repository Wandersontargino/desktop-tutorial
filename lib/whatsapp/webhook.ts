// Processamento do webhook da WhatsApp Cloud API.
//
// Contrato de privacidade (o número é pessoal e profissional):
// - Conversa pessoal: nenhum texto é gravado e nada é respondido. O registro
//   do evento guarda só metadados (tipo, timestamp, hash do wa_id, decisão).
// - Conversa comercial com a flag desligada: idem — só metadados, sem envio,
//   sem conversa e sem lead. É o estado "pronto para ligar".
// - Conversa comercial com a flag ligada: saudação BANT aprovada no primeiro
//   contato e registro de lead quando nome, cidade e valor da conta chegam.
//   O texto bruto das mensagens nunca é gravado; só os dados extraídos.
// - Conversa comercial expira após 24h sem interação comercial e aceita
//   opt-out ("pare/sair/cancelar"): expirada ou com opt-out, a mensagem é
//   reclassificada do zero e só uma nova intenção comercial reabre.
// - Palavras genéricas ("conta", "ar", "sol", "hora") só valem como mensagem
//   isolada de campanha, não dentro de frases pessoais (ver filter.ts).
//
// Idempotência: a Meta reenvia webhooks; cada evento é deduplicado pelo id da
// mensagem (wamid) e o lead pelo externalId 'whatsapp:<wamid>'.
import type {ImportDB} from '../bill-import-server.ts';
import {createLead} from '../lead-intake-server.ts';
import type {LeadInput} from '../lead-intake.ts';
import {purgeExpiredData} from '../retention.ts';
import {FIRST_REPLY_TEXT,type WhatsAppConfig} from './config.ts';
import {classifyMessage,isBareOptOutWord,isOptOutMessage} from './filter.ts';
import {extractLeadData,parseWebhookPayload,type ParsedEvent} from './messages.ts';
import {sendText,type SendResult} from './send.ts';
import {hashWaId,sha256Hex,verifySignature,verifyWebhookSubscription} from './signature.ts';

export type WebhookDeps={
 sendTextFn?:(waId:string,text:string)=>Promise<SendResult>;
 createLeadFn?:(db:ImportDB,ownerId:string,lead:LeadInput)=>Promise<{leadId:string;clientId:string;proposalId:string;replayed:boolean}>;
 now?:()=>Date;
};
// Achado 10 da auditoria de 2026-12-12: a conversa comercial expira após
// 24h sem interação comercial (COMMERCIAL_WINDOW_MS) e "pare/sair/cancelar"
// registra opt-out (state='optout'), que só uma nova palavra de campanha
// reabre. Sem isso, toda mensagem futura era tratada como comercial para
// sempre e palavras genéricas capturavam conversa pessoal (ver filter.ts).
export const COMMERCIAL_WINDOW_MS=24*60*60*1000;
const isConversationActive=(conversation:{state:string;last_seen_at:string}|null,nowMs:number)=>{
 if(!conversation||conversation.state==='optout')return false;
 const lastSeen=Date.parse(conversation.last_seen_at);
 return Number.isFinite(lastSeen)&&nowMs-lastSeen<COMMERCIAL_WINDOW_MS;
};
export type WebhookSummary={received:number;duplicates:number;ignored:number;commercial:number;greetingsSent:number;leadsCreated:number;statuses:number;skipped:number};
const emptySummary=():WebhookSummary=>({received:0,duplicates:0,ignored:0,commercial:0,greetingsSent:0,leadsCreated:0,statuses:0,skipped:0});

type ConversationRow={wa_id:string;state:string;greeted_at:string|null;lead_id:string|null;collected_name:string|null;collected_city:string|null;collected_bill_value:number|null;collected_home_ownership:string|null;last_seen_at:string};
async function eventExists(db:ImportDB,dedupeKey:string){
 const row=await db.prepare('SELECT id FROM whatsapp_events WHERE wamid=?').bind(dedupeKey).first<{id:string}>();
 return !!row;
}
async function recordEvent(db:ImportDB,event:ParsedEvent,dedupeKey:string,waIdHash:string,decision:string,reason:string,receivedAt:string){
 const id=`waevt_${(await sha256Hex(dedupeKey)).slice(0,40)}`;
 try{
  await db.prepare('INSERT INTO whatsapp_events (id,wamid,wa_id_hash,event_type,message_type,decision,reason,event_at,received_at) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING')
   .bind(id,dedupeKey,waIdHash,event.kind,event.messageType,decision,reason.slice(0,300),event.timestamp||'',receivedAt).all();
 }catch{/* registro de auditoria nunca derruba o webhook */}
}
async function getConversation(db:ImportDB,waId:string){
 return db.prepare('SELECT wa_id,state,greeted_at,lead_id,collected_name,collected_city,collected_bill_value,collected_home_ownership,last_seen_at FROM whatsapp_conversations WHERE wa_id=?').bind(waId).first<ConversationRow>();
}
async function recordOutbound(db:ImportDB,waId:string,result:SendResult,createdAt:string){
 try{
  await db.prepare('INSERT INTO whatsapp_outbound (id,wa_id,kind,template_name,provider_message_id,status,error,created_at) VALUES (?,?,?,?,?,?,?,?)')
   .bind(`waout_${crypto.randomUUID()}`,waId,'text',null,result.messageId||null,result.ok?'enviado':'erro',(result.error||result.skipped||'').slice(0,300)||null,createdAt).all();
 }catch{/* idem: auditoria não bloqueia o atendimento */}
}

async function processMessage(db:ImportDB,config:WhatsAppConfig,event:ParsedEvent,deps:Required<WebhookDeps>,summary:WebhookSummary){
 const receivedAt=deps.now().toISOString();
 const waIdHash=await hashWaId(event.waId,config.hashSecret);
 if(await eventExists(db,event.messageId)){summary.duplicates++;return;}
 const conversation=event.waId?await getConversation(db,event.waId):null;
 // Opt-out tem prioridade sobre o atalho da conversa aberta: "PARE" no meio
 // do BANT encerra o tratamento comercial. Com conversa existente, qualquer
 // forma de opt-out vale; sem conversa, só a palavra isolada registra.
 if(isOptOutMessage(event.text)&&(conversation||isBareOptOutWord(event.text))){
  const now=receivedAt;
  try{
   if(conversation){
    await db.prepare("UPDATE whatsapp_conversations SET state='optout',updated_at=? WHERE wa_id=?").bind(now,event.waId).all();
   }else{
    await db.prepare("INSERT INTO whatsapp_conversations (wa_id,wa_id_hash,state,greeted_at,lead_id,client_id,proposal_id,collected_name,collected_city,collected_bill_value,collected_home_ownership,first_seen_at,last_seen_at,updated_at) VALUES (?,?, 'optout',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,?,?,?) ON CONFLICT(wa_id) DO NOTHING")
     .bind(event.waId,waIdHash,now,now,now).all();
   }
  }catch{/* o evento abaixo registra o pedido mesmo se a conversa falhar */}
  await recordEvent(db,event,event.messageId,waIdHash,'optout_registrado','opt-out do contato',receivedAt);
  summary.ignored++;return;
 }
 // Conversa comercial já aberta e dentro da janela de 24h continua comercial:
 // as respostas ao BANT (nome, cidade, valor) nem sempre trazem palavra-chave.
 // Expirada ou com opt-out, a mensagem é reclassificada do zero — e só uma
 // nova intenção comercial reabre (o opt-out limpa a saudação, mas mantém os
 // dados já coletados).
 const active=isConversationActive(conversation,deps.now().getTime());
 const classification=active?{commercial:true,reason:'conversa comercial em andamento'}:classifyMessage({text:event.text,hasReferral:event.hasReferral,isButtonReply:event.isButtonReply});
 if(!classification.commercial){
  await recordEvent(db,event,event.messageId,waIdHash,'ignorado_pessoal',classification.reason,receivedAt);
  summary.ignored++;return;
 }
 if(conversation?.state==='optout'){
  await db.prepare("UPDATE whatsapp_conversations SET state='aguardando_dados',greeted_at=NULL,updated_at=? WHERE wa_id=?").bind(receivedAt,event.waId).all();
 }
 summary.commercial++;
 if(!config.enabled){
  await recordEvent(db,event,event.messageId,waIdHash,'comercial_flag_desligada',classification.reason,receivedAt);
  return;
 }
 // Flag ligada: abre/atualiza a conversa comercial (só conversas comerciais
 // têm linha aqui; o wa_id em claro é necessário para responder e é dado de
 // negócio fornecido pelo próprio contato ao iniciar o atendimento).
 const now=receivedAt;
 if(!conversation){
  await db.prepare("INSERT INTO whatsapp_conversations (wa_id,wa_id_hash,state,greeted_at,lead_id,client_id,proposal_id,collected_name,collected_city,collected_bill_value,collected_home_ownership,first_seen_at,last_seen_at,updated_at) VALUES (?,?, 'aguardando_dados',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,?,?,?) ON CONFLICT(wa_id) DO NOTHING")
   .bind(event.waId,waIdHash,now,now,now).all();
 }else{
  await db.prepare('UPDATE whatsapp_conversations SET last_seen_at=?,updated_at=? WHERE wa_id=?').bind(now,now,event.waId).all();
 }
 const current=await getConversation(db,event.waId);
 let decision='comercial_processado',reason=classification.reason;
 if(current&&!current.greeted_at){
  const result=await deps.sendTextFn(event.waId,FIRST_REPLY_TEXT);
  await recordOutbound(db,event.waId,result,now);
  if(result.ok){
   await db.prepare('UPDATE whatsapp_conversations SET greeted_at=?,updated_at=? WHERE wa_id=?').bind(now,now,event.waId).all();
   summary.greetingsSent++;decision='comercial_saudacao_enviada';
  }else decision='comercial_saudacao_falhou',reason=`${reason} · envio: ${result.error||result.skipped||'erro'}`;
 }
 // Dados do BANT: extrai desta mensagem e acumula na conversa até completar
 // nome + cidade + valor da conta. Texto bruto não é gravado.
 const extracted=extractLeadData(event.text,event.profileName);
 const fresh=await getConversation(db,event.waId);
 if(fresh){
  const merged={
   name:extracted.name||fresh.collected_name||'',
   city:extracted.city||fresh.collected_city||'',
   billValue:extracted.billValue??fresh.collected_bill_value??0,
   homeOwnership:extracted.homeOwnership||fresh.collected_home_ownership||'',
  };
  await db.prepare('UPDATE whatsapp_conversations SET collected_name=?,collected_city=?,collected_bill_value=?,collected_home_ownership=?,updated_at=? WHERE wa_id=?')
   .bind(merged.name||null,merged.city||null,merged.billValue||null,merged.homeOwnership||null,now,event.waId).all();
  if(!fresh.lead_id&&merged.name&&merged.city&&merged.billValue>0){
   if(!config.ownerId){decision='comercial_sem_owner';reason=`${reason} · COOPSUN_LEAD_INTAKE_OWNER_ID ausente`;}
   else{
    try{
     // Lead com origem 'whatsapp' e externalId prefixado pelo wamid (idempotência).
     const lead=await deps.createLeadFn(db,config.ownerId,{
      name:merged.name,city:merged.city,billValue:merged.billValue,source:'whatsapp',
      contact:'',phone:event.waId,email:'',externalId:`whatsapp:${event.messageId}`,
     });
     await db.prepare("UPDATE whatsapp_conversations SET lead_id=?,client_id=?,proposal_id=?,state='lead_criado',updated_at=? WHERE wa_id=?")
      .bind(lead.leadId,lead.clientId,lead.proposalId,now,event.waId).all();
     summary.leadsCreated++;decision='comercial_lead_criado';reason=`${reason} · lead ${lead.replayed?'reaproveitado':'criado'}`;
    }catch(error){
     decision='comercial_lead_falhou';reason=`${reason} · ${error instanceof Error?error.message:'erro ao registrar lead'}`;
    }
   }
  }
 }
 await recordEvent(db,event,event.messageId,waIdHash,decision,reason,receivedAt);
}

export async function processWebhookPayload(db:ImportDB,config:WhatsAppConfig,body:unknown,deps:WebhookDeps={}):Promise<WebhookSummary>{
 const resolved:Required<WebhookDeps>={
  sendTextFn:deps.sendTextFn??((waId,text)=>sendText(config,waId,text)),
  createLeadFn:deps.createLeadFn??createLead,
  now:deps.now??(()=>new Date()),
 };
 const summary=emptySummary();
 const events=parseWebhookPayload(body);
 summary.received=events.length;
 // Expurgo oportunista de metadados (retenção de 90 dias, achados 8 e 11):
 // melhor-esforço, nunca derruba o webhook.
 try{await purgeExpiredData(db,resolved.now());}catch{/* expurgo não bloqueia o atendimento */}
 for(const event of events){
  if(!event.messageId||!event.waId){summary.skipped++;continue;}
  if(event.kind==='status'){
   const dedupeKey=`${event.messageId}:${event.status||'status'}`;
   if(await eventExists(db,dedupeKey)){summary.duplicates++;continue;}
   await recordEvent(db,event,dedupeKey,await hashWaId(event.waId),'status_recebido',event.status||'status',resolved.now().toISOString());
   summary.statuses++;continue;
  }
  await processMessage(db,config,event,resolved,summary);
 }
 return summary;
}

// GET de verificação da Meta. Sem token configurado a integração está
// desligada (503); token errado é 403, como a Meta espera.
export function handleVerification(params:URLSearchParams,config:WhatsAppConfig):{status:number;body:string}{
 if(!config.verifyToken)return {status:503,body:'Integração de WhatsApp não configurada no servidor.'};
 const result=verifyWebhookSubscription(params,config.verifyToken);
 return result.ok?{status:200,body:result.challenge}:{status:403,body:'Verificação recusada.'};
}
// POST: sem WHATSAPP_APP_SECRET a integração falha fechada (503, nada é
// processado nem gravado), como o GET de verificação. Assinatura inválida
// é 401 e nada é processado. Assinatura válida responde 200 mesmo com
// JSON inesperado, para a Meta não entrar em tempestade de reenvios.
export async function handlePost(db:ImportDB,config:WhatsAppConfig,rawBody:string,signatureHeader:string|null,deps:WebhookDeps={}):Promise<{status:number;summary:WebhookSummary|null}>{
 if(!config.appSecret)return {status:503,summary:null};
 if(!(await verifySignature(rawBody,signatureHeader,config.appSecret)))return {status:401,summary:null};
 let body:unknown;
 try{body=JSON.parse(rawBody);}catch{return {status:200,summary:null};}
 const summary=await processWebhookPayload(db,config,body,deps);
 return {status:200,summary};
}
