// Leitura do payload do webhook da Cloud API e extração dos dados do lead.
// Só os campos necessários atravessam esta fronteira; o restante do payload
// (metadados do aparelho, ids internos da Meta etc.) é descartado aqui.
import {brNumber} from '../bill.ts';
import {normalizeText} from './filter.ts';

export type ParsedEvent={
 kind:'message'|'status'|'other';
 // Id da mensagem da Meta (wamid...) — chave de idempotência dos eventos.
 messageId:string;
 waId:string;
 // Timestamp do evento (segundos desde a época, como a Meta envia).
 timestamp:string;
 messageType:string;
 // Texto classificável: corpo do texto ou legenda de mídia. Nunca é gravado
 // para conversa pessoal; para comercial, só os dados extraídos viram lead.
 text:string;
 hasReferral:boolean;
 isButtonReply:boolean;
 // Nome de perfil público do WhatsApp (contacts[].profile.name), quando a Meta envia.
 profileName:string;
 status:string;
};
const asRecord=(value:unknown):Record<string,unknown>=>(value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{});
const asArray=(value:unknown):unknown[]=>Array.isArray(value)?value:[];
const asText=(value:unknown)=>typeof value==='string'?value:'';

function messageText(message:Record<string,unknown>):string{
 const type=asText(message.type);
 if(type==='text')return asText(asRecord(message.text).body);
 if(type==='image'||type==='document'||type==='video')return asText(asRecord(message[type]).caption);
 if(type==='button')return asText(asRecord(message.button).text);
 if(type==='interactive'){
  const interactive=asRecord(message.interactive);
  return asText(asRecord(interactive.button_reply).title)||asText(asRecord(interactive.list_reply).title);
 }
 return '';
}
// Achata entry[].changes[].value.{messages,statuses} numa lista de eventos.
export function parseWebhookPayload(body:unknown):ParsedEvent[]{
 const events:ParsedEvent[]=[];
 for(const entry of asArray(asRecord(body).entry)){
  for(const change of asArray(asRecord(entry).changes)){
   const value=asRecord(asRecord(change).value);
   const profiles=new Map<string,string>();
   for(const contact of asArray(value.contacts)){
    const item=asRecord(contact);
    profiles.set(asText(item.wa_id),asText(asRecord(item.profile).name));
   }
   for(const raw of asArray(value.messages)){
    const message=asRecord(raw),waId=asText(message.from),type=asText(message.type);
    events.push({
     kind:'message',messageId:asText(message.id),waId,timestamp:asText(message.timestamp),
     messageType:type||'unknown',text:messageText(message),
     hasReferral:!!message.referral&&typeof message.referral==='object',
     isButtonReply:type==='button'||type==='interactive',
     profileName:profiles.get(waId)||'',status:'',
    });
   }
   for(const raw of asArray(value.statuses)){
    const status=asRecord(raw);
    events.push({
     kind:'status',messageId:asText(status.id),waId:asText(status.recipient_id),
     timestamp:asText(status.timestamp),messageType:'status',text:'',
     hasReferral:false,isButtonReply:false,profileName:'',status:asText(status.status),
    });
   }
  }
 }
 return events;
}

// Municípios da Grande Belém e entorno atendidos pela CoopSun, para reconhecer
// a cidade na resposta ao BANT sem adivinhar: fora desta lista (e sem o padrão
// explícito "cidade: ..."), a cidade fica pendente para atendimento humano.
const KNOWN_CITIES:Record<string,string>={'ananindeua':'Ananindeua • PA','belem':'Belém • PA','marituba':'Marituba • PA','benevides':'Benevides • PA','santa barbara do para':'Santa Bárbara do Pará • PA','santa izabel do para':'Santa Izabel do Pará • PA','castanhal':'Castanhal • PA','barcarena':'Barcarena • PA','abaetetuba':'Abaetetuba • PA','sao caetano de odivelas':'São Caetano de Odivelas • PA','vigia':'Vigia • PA','colares':'Colares • PA','bujaru':'Bujaru • PA','concordia do para':'Concórdia do Pará • PA','tome-acu':'Tomé-Açu • PA','acailandia':'Açailândia • MA'};
export type ExtractedLeadData={name?:string;city?:string;billValue?:number;homeOwnership?:'propria'|'alugada'};
// Extrai nome, cidade, valor da conta e posse do imóvel da resposta ao BANT.
// Conservador: só aceita padrões claros; o que não casar fica para o humano.
export function extractLeadData(text:string,profileName=''):ExtractedLeadData{
 const data:ExtractedLeadData={};
 const normalized=normalizeText(text);
 const nameMatch=text.match(/meu nome (?:é|eh|e)\s+([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ ]{1,60})/i)||text.match(/^(?:sou|aqui é|aqui e)\s+(?:o |a )?([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ ]{1,60})/i);
 const rawName=(nameMatch?.[1]||'').replace(/\s+/g,' ').trim().replace(/[.!,]+$/,'');
 if(rawName&&rawName.length>=2)data.name=rawName.slice(0,120);
 else if(profileName.trim())data.name=profileName.trim().slice(0,120);
 const explicitCity=text.match(/cidade\s*[:\-]\s*([A-Za-zÀ-ÿ ]{2,60})/i);
 if(explicitCity)data.city=explicitCity[1].replace(/\s+/g,' ').trim().replace(/[.!,]+$/,'').slice(0,120);
 else for(const [key,label] of Object.entries(KNOWN_CITIES))if(new RegExp(`(^|[^a-z0-9])${key.replace(/[-]/g,'[- ]')}([^a-z0-9]|$)`).test(normalized)){data.city=label;break;}
 const valuePatterns=[/r\$\s*([\d.]+(?:,\d{1,2})?)/i,/conta[^0-9]{0,30}?([\d.]+(?:,\d{1,2})?)/i,/([\d.]+(?:,\d{1,2})?)\s*reais/i,/valor[^0-9]{0,20}?([\d.]+(?:,\d{1,2})?)/i];
 for(const pattern of valuePatterns){
  const match=normalized.match(pattern);
  if(!match)continue;
  const value=brNumber(match[1]);
  if(Number.isFinite(value)&&value>0&&value<=100000){data.billValue=value;break;}
 }
 if(/\b(propria|proprio|minha casa|meu imovel|casa propria)\b/.test(normalized))data.homeOwnership='propria';
 else if(/\b(alugada|aluguel|alugado)\b/.test(normalized))data.homeOwnership='alugada';
 return data;
}
