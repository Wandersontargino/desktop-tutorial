// Cadastro público de lead ("Cadastre-se") — captura, não conta.
//
// O navegador nunca segura o token de intake (POST /api/leads/intake): esta
// rota própria valida no servidor e chama createLead direto com o ownerId do
// ambiente. Reutiliza normalizeLeadPayload (só os campos do contrato
// atravessam) e o mesmo contador de tentativas do intake por token
// (intake_attempts), com os mesmos limites em sucesso
// (lib/intake-limits.ts: 60 criações/hora por IP, 200/hora no total) e o
// mesmo bloqueio de falhas (10 falhas/15 min por IP).
//
// Campos do formulário: nome, WhatsApp, cidade, interesse
// (simulação / limpeza / projeto / outro) e e-mail opcional; valor da conta
// opcional (quando informado, o rascunho já nasce com a estimativa de
// consumo; sem ele, o rascunho fica com as pendências 'fatura' e
// 'consumo (kWh)'). O interesse não faz parte do contrato de intake
// (leadIntakeSchema, estrito); ele vai só no payload de auditoria do
// lead_intakes, nunca em proposta ou perfil.
//
// Respostas nunca contêm token, nem dados de outros leads: sucesso devolve
// só {ok:true}. Honeypot: o campo `website` precisa vir vazio — bot que o
// preenche recebe o mesmo 400 genérico, sem revelar o motivo.
import {z} from 'zod';
import {normalizeLeadPayload,type LeadInput} from './lead-intake.ts';
import {createLead,LeadFailure} from './lead-intake-server.ts';
import {checkIntakeSuccessLimits} from './intake-limits.ts';
import {purgeExpiredData} from './retention.ts';
import type {ImportDB} from './bill-import-server.ts';

export const PUBLIC_LEAD_INTERESTS=['simulacao','limpeza','projeto','outro'] as const;
export type PublicLeadInterest=(typeof PUBLIC_LEAD_INTERESTS)[number];
export const PUBLIC_LEAD_INTEREST_LABELS:Record<PublicLeadInterest,string>={
 simulacao:'Simulação da minha conta',
 limpeza:'Limpeza / manutenção',
 projeto:'Projeto completo de energia solar',
 outro:'Outro assunto',
};

export const publicLeadSignupSchema=z.object({
 name:z.string().trim().min(1,'Informe o seu nome.').max(300),
 phone:z.string().trim().min(1,'Informe o seu WhatsApp.').max(40)
  .refine(v=>{const d=v.replace(/\D/g,'');return d.length>=10&&d.length<=15;},'Informe um WhatsApp válido com DDD.'),
 city:z.string().trim().min(1,'Informe a sua cidade.').max(300),
 interest:z.enum(PUBLIC_LEAD_INTERESTS),
 email:z.union([z.literal(''),z.string().trim().email('Informe um e-mail válido.')]).optional().default(''),
 billValue:z.number().finite().positive('Informe o valor da conta maior que zero.').max(1e6).optional(),
 // Honeypot: campo invisível no formulário; humano deixa vazio.
 website:z.string().max(300).optional().default(''),
}).strict();

export type PublicLeadSignupInput=z.infer<typeof publicLeadSignupSchema>;

const MAX_FAILURES=10,WINDOW_MS=15*60*1000;

export type PublicLeadHandlerInput={
 db:ImportDB;
 ownerId:string;
 /** Hash do IP (HMAC, como na rota de intake); nunca o IP em claro. */
 ipHash:string;
 /** Corpo já lido (JSON). */
 body:unknown;
 now?:Date;
};

export type PublicLeadHandlerResult={status:number;body:Record<string,unknown>};

/** Monta o LeadInput a partir do formulário validado. Sem valor da conta, o
 * rascunho nasce com consumo estimado mínimo e as pendências de fatura e
 * consumo — nunca com número inventado. */
export function publicLeadToLeadInput(parsed:PublicLeadSignupInput):LeadInput{
 const normalized=normalizeLeadPayload({
  name:parsed.name,city:parsed.city,phone:parsed.phone,email:parsed.email,
  billValue:parsed.billValue,
 });
 return {
  name:String(normalized.name??parsed.name).trim(),
  city:String(normalized.city??parsed.city).trim(),
  billValue:typeof normalized.billValue==='number'?normalized.billValue:0,
  source:'manual',
  contact:'',
  phone:String(normalized.phone??parsed.phone).trim(),
  email:String(normalized.email??parsed.email).trim(),
  externalId:'',
  interest:parsed.interest,
 };
}

export async function handlePublicLeadSignup(input:PublicLeadHandlerInput):Promise<PublicLeadHandlerResult>{
 const now=input.now??new Date();
 if(!input.ownerId)return {status:503,body:{error:'Cadastro indisponível no momento.'}};
 if(!input.db)return {status:503,body:{error:'Cadastro indisponível no momento.'}};
 const db=input.db,since=new Date(now.getTime()-WINDOW_MS).toISOString();
 const recordAttempt=async(success:boolean)=>{try{await db.prepare('INSERT INTO intake_attempts (id,ip_hash,success,attempted_at) VALUES (?,?,?,?)').bind(`attempt_${crypto.randomUUID()}`,input.ipHash,success?1:0,now.toISOString()).all();}catch{}};
 try{
  const failures=await db.prepare('SELECT COUNT(*) AS n FROM intake_attempts WHERE ip_hash=? AND success=0 AND attempted_at>=?').bind(input.ipHash,since).first<{n:number}>();
  if((failures?.n||0)>=MAX_FAILURES)return {status:429,body:{error:'Muitas tentativas inválidas. Tente novamente em alguns minutos.'}};
 }catch{/* sem o contador, a validação continua obrigatória abaixo */}
 const raw=(input.body&&typeof input.body==='object'&&!Array.isArray(input.body))?input.body as Record<string,unknown>:{};
 // Honeypot preenchido: mesmo 400 genérico da validação, sem revelar o motivo.
 if(typeof raw.website==='string'&&raw.website.trim()!==''){
  await recordAttempt(false);
  return {status:400,body:{error:'Não foi possível registrar o cadastro. Confira os dados e tente novamente.'}};
 }
 const parsed=publicLeadSignupSchema.safeParse(raw);
 if(!parsed.success){
  await recordAttempt(false);
  return {status:400,body:{error:parsed.error.issues.map(i=>`${i.path.join('.')}: ${i.message}`).join(' • ')}};
 }
 const limit=await checkIntakeSuccessLimits(db,input.ipHash,now);
 if(!limit.allowed)return {status:429,body:{error:'Muitas criações de leads. Tente novamente em alguns minutos.'}};
 await recordAttempt(true);
 try{await purgeExpiredData(db,now);}catch{/* expurgo não bloqueia o cadastro */}
 try{
  await createLead(db,input.ownerId,publicLeadToLeadInput(parsed.data),now);
  return {status:201,body:{ok:true}};
 }catch(e){
  return {status:e instanceof LeadFailure?e.status:503,body:{error:e instanceof LeadFailure?e.message:'Não foi possível registrar o cadastro. Tente novamente.'}};
 }
}
