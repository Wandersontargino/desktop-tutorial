import {draftProposalFromLead,profileFromLead,leadContact,type LeadInput} from './lead-intake.ts';
import type {ImportDB} from './bill-import-server.ts';
import {calculate,type SolarInput} from './solar.ts';
import {effectiveStage} from './crm.ts';

export class LeadFailure extends Error{status:number;constructor(message:string,status=400){super(message);this.status=status;}}
type Stored={id:string;owner_id:string;kind:string;payload:string;revision:number;created_at:string;updated_at:string};
type IntakeRow={id:string;client_id:string;proposal_id:string;payload:string};
async function digest(value:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(v=>v.toString(16).padStart(2,'0')).join('');}
const digits=(value:string)=>value.replace(/\D/g,'').replace(/^55(?=\d{10,11}$)/,'');

export async function createLead(db:ImportDB,owner:string,lead:LeadInput,now=new Date()){
 const receivedAt=now.toISOString();
 // A chave de idempotência inclui a origem: ids sequenciais de sistemas diferentes não colidem.
 const externalKey=lead.externalId?`${lead.source}:${lead.externalId}`:'';
 // Achado 9 da auditoria de 2026-12-12: replay com dados divergentes (mesmo
 // externalId, outro cliente/valor) é sinal de pré-registro ou reenvio
 // errado — grava um alerta auditável e sinaliza na resposta, sem descartar
 // em silêncio. Campos ausentes no registro antigo não contam como divergência.
 const contactFingerprint=async()=>{
  const {phone,email}=leadContact(lead);
  if(!phone&&!email)return '';
  return digest(`phone:${digits(phone)}|email:${email.toLowerCase()}`);
 };
 const replay=async()=>{
  if(!externalKey)return null;
  const row=await db.prepare('SELECT id,client_id,proposal_id,payload FROM lead_intakes WHERE owner_id=? AND external_id=?').bind(owner,externalKey).first<IntakeRow>();
  if(!row)return null;
  const proposal=await db.prepare("SELECT payload FROM solar_records WHERE id=? AND owner_id=? AND kind='proposal'").bind(row.proposal_id,owner).first<{payload:string}>();
  const data=proposal?JSON.parse(proposal.payload) as SolarInput:null;
  const base={leadId:row.id,clientId:row.client_id,proposalId:row.proposal_id,replayed:true,crmStage:data?effectiveStage(data):'novo',status:data?.status||'Rascunho'};
  let divergent=false;
  try{
   const stored=JSON.parse(row.payload) as {source?:string;city?:string;billValue?:number;name?:string;contactHash?:string};
   const incoming=await contactFingerprint();
   divergent=(stored.city!==undefined&&stored.city!==lead.city.trim())
    ||(stored.billValue!==undefined&&stored.billValue!==lead.billValue)
    ||(stored.name!==undefined&&stored.name!==lead.name.trim())
    ||(stored.contactHash!==undefined&&stored.contactHash!==''&&stored.contactHash!==incoming);
  }catch{divergent=false;}
  if(!divergent)return base;
  let storedSummary:{name?:string;city?:string;billValue?:number}={};
  try{storedSummary=JSON.parse(row.payload) as {name?:string;city?:string;billValue?:number};}catch{storedSummary={};}
  const expectedSummary=JSON.stringify({name:storedSummary.name||'',city:storedSummary.city||'',billValue:storedSummary.billValue??null});
  const receivedSummary=JSON.stringify({name:lead.name.trim(),city:lead.city.trim(),billValue:lead.billValue});
  try{
   const alertId=`alert_${(await digest(`${owner}|${externalKey}|${receivedSummary}`)).slice(0,40)}`;
   await db.prepare('INSERT INTO lead_replay_alerts (id,owner_id,external_id,source,expected_summary,received_summary,created_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING')
    .bind(alertId,owner,externalKey,lead.source,expectedSummary,receivedSummary,receivedAt).all();
  }catch{/* sem a tabela (banco pré-migration), o alerta só vai na resposta */}
  return {...base,replayDivergent:true};
 };
 const prior=await replay();if(prior)return prior;
 const {phone,email}=leadContact(lead);
 // Reutiliza o perfil quando o contato já existe nesta conta; nunca sobrescreve o cadastro.
 let clientId='';
 if(email||phone){
  const matches=await db.prepare("SELECT * FROM solar_records WHERE owner_id=? AND kind='client' AND ((?<>'' AND lower(json_extract(payload,'$.email'))=lower(?)) OR (?<>'' AND json_extract(payload,'$.phone')=?)) LIMIT 2").bind(owner,email,email,phone,phone).all<Stored>();
  if(matches.results.length>1)throw new LeadFailure('Mais de um perfil corresponde ao contato informado. Revise os cadastros em Clientes.',409);
  clientId=matches.results[0]?.id||'';
  if(!clientId&&phone){
   // Telefones chegam em formatos variados; compara só os dígitos (sem DDI 55) entre os perfis com telefone.
   const byPhone=await db.prepare("SELECT * FROM solar_records WHERE owner_id=? AND kind='client' AND COALESCE(json_extract(payload,'$.phone'),'')<>'' LIMIT 500").bind(owner).all<Stored>();
   const found=byPhone.results.filter(r=>digits(JSON.parse(r.payload).phone||'')===digits(phone));
   if(found.length>1)throw new LeadFailure('Mais de um perfil corresponde ao telefone informado. Revise os cadastros em Clientes.',409);
   clientId=found[0]?.id||'';
  }
 }
 const reusedClient=!!clientId;
 if(!clientId){
  const identity=email?`email:${email.toLowerCase()}`:phone?`phone:${digits(phone)}`:`lead:${crypto.randomUUID()}`;
  clientId=`client_${(await digest(`${owner}|${identity}`)).slice(0,40)}`;
 }
 const proposalId=externalKey?`lead_${(await digest(`${owner}|${externalKey}`)).slice(0,40)}`:`lead_${crypto.randomUUID()}`;
 const leadId=`intake_${(await digest(`${owner}|${externalKey||proposalId}`)).slice(0,40)}`;
 const count=await db.prepare('SELECT COUNT(*) AS count FROM solar_records WHERE owner_id=?').bind(owner).first<{count:number}>();
 if((count?.count||0)+(reusedClient?1:2)>5000)throw new LeadFailure('Limite de registros atingido. Exporte e organize sua base.',400);
 const proposal={...draftProposalFromLead(lead,receivedAt),clientId};
 calculate(proposal);
 // O registro de entrada guarda só o mínimo para auditoria, sem contato bruto duplicado.
 // Nome e impressão do contato entram para detectar replay divergente (achado 9):
 // a impressão é o hash do telefone/e-mail normalizados, nunca o valor em claro.
 const intakePayload=JSON.stringify({source:lead.source,externalId:lead.externalId,name:lead.name.trim(),contactHash:await contactFingerprint(),billValue:lead.billValue,city:lead.city,...(lead.consumptionKwh?{consumptionKwh:lead.consumptionKwh}:{}),...(lead.interest?{interest:lead.interest}:{})});
 const statements=[
  db.prepare('INSERT INTO solar_records (id,owner_id,kind,payload,revision,created_at,updated_at) VALUES (?,?,?,?,1,?,?) ON CONFLICT(id) DO NOTHING').bind(clientId,owner,'client',JSON.stringify(profileFromLead(lead)),receivedAt,receivedAt),
  db.prepare("INSERT INTO solar_records (id,owner_id,kind,payload,revision,created_at,updated_at) SELECT ?,?,'proposal',?,1,?,? WHERE EXISTS(SELECT 1 FROM solar_records WHERE id=? AND owner_id=? AND kind='client')").bind(proposalId,owner,JSON.stringify(proposal),receivedAt,receivedAt,clientId,owner),
  db.prepare('INSERT INTO lead_intakes (id,owner_id,external_id,source,payload,client_id,proposal_id,created_at) VALUES (?,?,?,?,?,?,?,?)').bind(leadId,owner,externalKey||null,lead.source,intakePayload,clientId,proposalId,receivedAt),
 ];
 try{
  const result=await db.batch(statements);
  if(!result[1]?.meta.changes)throw new LeadFailure('Não foi possível vincular o lead ao perfil do cliente.',409);
 }catch(error){
  const done=await replay();if(done)return done;
  if(error instanceof LeadFailure)throw error;
  throw new LeadFailure('Não foi possível registrar o lead. Tente novamente com o mesmo identificador externo.',503);
 }
 return {leadId,clientId,proposalId,replayed:false,reusedClient,crmStage:'novo' as const,status:'Rascunho'};
}
