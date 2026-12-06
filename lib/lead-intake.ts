import {DEFAULT_INPUT,type SolarInput,type LeadSource} from './solar.ts';
import type {ClientProfile} from './client-project.ts';

export type LeadInput={name:string;city:string;billValue:number;source:LeadSource;contact:string;phone:string;email:string;externalId:string};

const SOURCE_ALIASES:Record<string,LeadSource>={simulador:'simulador',simulator:'simulador',quiz:'quiz',direct:'direct',dm:'direct',instagram:'direct',manual:'manual'};
// Normaliza aliases comuns dos sistemas de origem (simulador, quiz, Direct) para o contrato interno.
export function normalizeLeadPayload(raw:unknown):Record<string,unknown>{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return {};
 const source=raw as Record<string,unknown>,pick=(...keys:string[])=>{for(const key of keys){if(source[key]!==undefined)return source[key];}return undefined;};
 const origin=String(pick('source','origem')??'manual').trim().toLowerCase();
 return {
  name:pick('name','nome'),
  city:pick('city','cidade'),
  billValue:pick('billValue','valorConta','valor_conta','conta','bill_value'),
  source:SOURCE_ALIASES[origin]??origin,
  contact:pick('contact','contato')??'',
  phone:pick('phone','telefone','whatsapp')??'',
  email:pick('email','e-mail')??'',
  externalId:pick('externalId','idExterno','external_id','id')??'',
 };
}
export function leadContact(lead:LeadInput):{phone:string;email:string}{
 let phone=lead.phone.trim(),email=lead.email.trim();
 const contact=lead.contact.trim();
 if(contact){if(contact.includes('@')){if(!email)email=contact;}else if(!phone)phone=contact;}
 return {phone,email};
}
export function profileFromLead(lead:LeadInput):ClientProfile{
 const {phone,email}=leadContact(lead);
 return {name:lead.name.trim(),document:'',identityDocument:'',phone,email,city:lead.city.trim(),address:'',consumerUnits:[],distributor:'',classification:'',lastBillReference:'',lastBillTotal:lead.billValue,recurringBillTotal:0,lastConsumption:0,averageConsumption:0,peakConsumption:0,sourceFileName:'',source:'lead'};
}
// Rascunho criado somente com os dados fornecidos pelo lead. O consumo em kWh não foi
// fornecido: ele é estimado a partir do valor da conta e da tarifa padrão da plataforma,
// marcado como estimativa pendente de conferência (nunca apresentado como dado real).
export function draftProposalFromLead(lead:LeadInput,receivedAt:string):SolarInput{
 const {phone,email}=leadContact(lead);
 const estimatedConsumption=Math.max(1,Math.round(lead.billValue/DEFAULT_INPUT.tariff));
 const originLabel={simulador:'simulador',quiz:'quiz',direct:'Direct',manual:'cadastro manual'}[lead.source];
 return {...structuredClone(DEFAULT_INPUT),
  client:lead.name.trim(),city:lead.city.trim(),phone,email,
  billTotal:lead.billValue,billConsumption:0,billReviewed:false,billAnalysis:null,billAnalyses:[],
  consumption:estimatedConsumption,target:estimatedConsumption,monthlyConsumption:Array(12).fill(estimatedConsumption),
  tariffConfirmed:false,tariffSource:'',costsConfirmed:false,hspConfirmed:false,isSimulation:false,
  status:'Rascunho',crmStage:'novo',
  notes:`Lead recebido via ${originLabel} em ${receivedAt.slice(0,10)}. Valor da conta informado: R$ ${lead.billValue.toFixed(2)}. O consumo em kWh é uma estimativa preliminar a partir desse valor; confirme a fatura, a tarifa e os custos antes de apresentar. Valores sujeitos à vistoria e à confirmação das condições de instalação.`,
  leadIntake:{source:lead.source,externalId:lead.externalId,billValue:lead.billValue,receivedAt,estimatedConsumption:true,pendingFields:['fatura','consumo (kWh)','tarifa','custos','irradiação (HSP)']},
 };
}
