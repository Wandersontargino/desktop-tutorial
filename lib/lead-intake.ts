import {DEFAULT_INPUT,cipForConsumption,type SolarInput,type LeadSource} from './solar.ts';
import {cipClassFromText,cipConfigFor,cipForBand,type CipClass} from './cip.ts';
import {brNumber,type BillHistory} from './bill.ts';
import type {ClientProfile} from './client-project.ts';

export type LeadInput={name:string;city:string;billValue:number;source:LeadSource;contact:string;phone:string;email:string;externalId:string;consumptionKwh?:number;averageConsumptionKwh?:number;tariff?:number;lighting?:number;billReference?:string;phase?:30|50|100;distributor?:string;classification?:string;municipality?:string;cipClass?:CipClass;history?:BillHistory[];
 /** Interesse declarado no cadastro público ("Cadastre-se"); só vai para o
  * payload de auditoria do lead_intakes, nunca para proposta ou perfil. */
 interest?:'simulacao'|'limpeza'|'projeto'|'outro'};

const SOURCE_ALIASES:Record<string,LeadSource>={simulador:'simulador',simulator:'simulador',quiz:'quiz',direct:'direct',dm:'direct',instagram:'direct',whatsapp:'whatsapp',whats:'whatsapp',manual:'manual'};
const MONTH_ABBR:Record<string,string>={jan:'01',fev:'02',mar:'03',abr:'04',mai:'05',jun:'06',jul:'07',ago:'08',set:'09',out:'10',nov:'11',dez:'12'};
// Aceita "2026-11", "11/2026" e "NOV/26" (grafia do gráfico de histórico da fatura).
function normalizePeriod(raw:unknown):string{
 const value=String(raw??'').trim().toLowerCase();
 const iso=value.match(/^(20\d{2})-(0[1-9]|1[0-2])$/);if(iso)return `${iso[1]}-${iso[2]}`;
 const br=value.match(/^(0[1-9]|1[0-2])[/-](20\d{2})$/);if(br)return `${br[2]}-${br[1]}`;
 const abbr=value.match(/^([a-z]{3})[/-](\d{2}|20\d{2})$/);if(abbr&&MONTH_ABBR[abbr[1]])return `${abbr[2].length===2?'20'+abbr[2]:abbr[2]}-${MONTH_ABBR[abbr[1]]}`;
 return value;
}
function normalizeHistory(raw:unknown):BillHistory[]|undefined{
 if(!Array.isArray(raw))return undefined;
 return raw.map(entry=>{
  if(!entry||typeof entry!=='object')return {period:'',kwh:NaN};
  const item=entry as Record<string,unknown>,pick=(...keys:string[])=>{for(const key of keys){if(item[key]!==undefined)return item[key];}return undefined;};
  const kwh=pick('kwh','consumo','consumption','valor');
  return {period:normalizePeriod(pick('period','periodo','mes','mês','referencia','referência')),kwh:typeof kwh==='string'?brNumber(kwh):kwh as number};
 });
}
function normalizePhase(raw:unknown):30|50|100|undefined{
 if(raw===undefined||raw===null||raw==='')return undefined;
 const value=String(raw).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 if(value==='30'||value.startsWith('mono'))return 30;
 if(value==='50'||value.startsWith('bi'))return 50;
 if(value==='100'||value.startsWith('tri'))return 100;
 return Number(raw) as 30|50|100;
}
// Normaliza aliases comuns dos sistemas de origem (simulador, quiz, Direct) para o contrato interno.
// Só os campos do contrato são copiados: documento, endereço e unidade consumidora
// enviados por engano nunca atravessam esta fronteira.
export function normalizeLeadPayload(raw:unknown):Record<string,unknown>{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return {};
 const source=raw as Record<string,unknown>,pick=(...keys:string[])=>{for(const key of keys){if(source[key]!==undefined)return source[key];}return undefined;};
 const num=(...keys:string[])=>{const value=pick(...keys);return typeof value==='string'?brNumber(value):value;};
 const origin=String(pick('source','origem')??'manual').trim().toLowerCase();
 const normalized:Record<string,unknown>={
  name:pick('name','nome'),
  city:pick('city','cidade'),
  billValue:num('billValue','valorConta','valor_conta','conta','bill_value'),
  source:SOURCE_ALIASES[origin]??origin,
  contact:pick('contact','contato')??'',
  phone:pick('phone','telefone','whatsapp')??'',
  email:pick('email','e-mail')??'',
  externalId:pick('externalId','idExterno','external_id')??'',
 };
 const consumptionKwh=num('consumptionKwh','consumoKwh','consumo_kwh','consumo');
 if(consumptionKwh!==undefined)normalized.consumptionKwh=consumptionKwh;
 const averageConsumptionKwh=num('averageConsumptionKwh','consumoMedioKwh','consumo_medio_kwh','consumoMedio','mediaConsumo');
 if(averageConsumptionKwh!==undefined)normalized.averageConsumptionKwh=averageConsumptionKwh;
 const tariff=num('tariff','tarifa','tarifaEfetiva','precoUnitario');
 if(tariff!==undefined)normalized.tariff=tariff;
 const lighting=num('lighting','cip','iluminacao','iluminação','cosip');
 if(lighting!==undefined)normalized.lighting=lighting;
 const billReference=pick('billReference','referenciaConta','referencia','referência','competencia','competência');
 if(billReference!==undefined)normalized.billReference=String(billReference);
 const phase=normalizePhase(pick('phase','fase','tipoLigacao','ligacao'));
 if(phase!==undefined)normalized.phase=phase;
 const distributor=pick('distributor','concessionaria','concessionária','distribuidora');
 if(distributor!==undefined)normalized.distributor=String(distributor);
 const classification=pick('classification','classificacao','classificação');
 if(classification!==undefined)normalized.classification=String(classification);
 const municipality=pick('municipality','municipio','município','cidadeInstalacao','cidade_instalacao');
 if(municipality!==undefined)normalized.municipality=String(municipality);
 const cipClass=cipClassFromText(String(pick('cipClass','classeCip','classe','classeConsumo','classe_consumo')??classification??''));
 if(cipClass)normalized.cipClass=cipClass;
 const history=normalizeHistory(pick('history','historico','histórico','historicoConsumo'));
 if(history!==undefined)normalized.history=history;
 return normalized;
}
export function leadContact(lead:LeadInput):{phone:string;email:string}{
 let phone=lead.phone.trim(),email=lead.email.trim();
 const contact=lead.contact.trim();
 if(contact){if(contact.includes('@')){if(!email)email=contact;}else if(!phone)phone=contact;}
 return {phone,email};
}
// Histórico utilizável: 12 meses consecutivos, como no projeto criado a partir da
// fatura (recentHistory). Histórico parcial ou com lacuna não vira consumo detalhado.
export function validBillHistory(history?:BillHistory[]):BillHistory[]{
 if(!history?.length)return [];
 const recent=history.filter(h=>/^20\d{2}-(0[1-9]|1[0-2])$/.test(h.period)&&Number.isFinite(h.kwh)).slice().sort((a,b)=>a.period.localeCompare(b.period)).slice(-12);
 if(recent.length!==12)return [];
 const serial=(s:string)=>Number(s.slice(0,4))*12+Number(s.slice(5));
 return recent.every((h,i)=>!i||serial(h.period)-serial(recent[i-1].period)===1)?recent:[];
}
const round1=(value:number)=>Math.round(value*10)/10;
function billStats(lead:LeadInput){
 const history=validBillHistory(lead.history);
 const historyAverage=history.length?round1(history.reduce((sum,h)=>sum+h.kwh,0)/12):undefined;
 const billConsumption=lead.consumptionKwh??(history.length?history[history.length-1].kwh:0);
 const average=historyAverage??lead.averageConsumptionKwh;
 const peak=history.length?Math.max(...history.map(h=>h.kwh)):billConsumption;
 return {history,billConsumption,average,peak};
}
export function profileFromLead(lead:LeadInput):ClientProfile{
 const {phone,email}=leadContact(lead),stats=billStats(lead);
 return {name:lead.name.trim(),document:'',identityDocument:'',phone,email,city:lead.city.trim(),address:'',consumerUnits:[],distributor:lead.distributor?.trim()??'',classification:lead.classification?.trim()??'',lastBillReference:lead.billReference?.trim()??'',lastBillTotal:lead.billValue,recurringBillTotal:0,lastConsumption:stats.billConsumption,averageConsumption:stats.average??0,peakConsumption:stats.peak,sourceFileName:'',source:'lead'};
}
// Rascunho criado somente com os dados fornecidos pelo lead. Sem dados da conta, o
// consumo em kWh é estimado a partir do valor da conta e da tarifa padrão, marcado
// como estimativa pendente de conferência (nunca apresentado como dado real). Com o
// consumo lido da conta enviada pelo cliente e confirmado por ele no atendimento, o
// dimensionamento usa o consumo real (e a média/histórico de 12 meses quando vieram)
// e as pendências caem para o que a conta não resolve: tarifa sem a componente Fio B
// da tabela oficial, custos e irradiação.
export function draftProposalFromLead(lead:LeadInput,receivedAt:string):SolarInput{
 const {phone,email}=leadContact(lead),stats=billStats(lead);
 const hasRealConsumption=stats.billConsumption>0;
 // Município + classe da CIP: do cadastro/fatura quando vierem; ausentes,
 // assumem Ananindeua/residencial de forma declarada (pendência registrada).
 const cip=cipConfigFor(lead.municipality??lead.city,lead.cipClass??lead.classification,{billCip:lead.lighting??null});
 // §8.4: o valor da conta inclui a CIP; estimar o consumo sem descontá-la
 // superestima o sistema em ~12% (R$ 1.600 → 1.206 kWh em vez de 1.072 kWh).
 // Desconta a CIP da faixa e repete até a faixa estabilizar (no máx. 3 vezes).
 let estimatedConsumption=Math.max(1,Math.round(lead.billValue/DEFAULT_INPUT.tariff));
 for(let i=0;i<3;i++){
  const bandCip=cipForBand(cip.municipality,cip.cipClass,estimatedConsumption,cip.billCip).value;
  const next=Math.max(1,Math.round((lead.billValue-bandCip)/DEFAULT_INPUT.tariff));
  if(next===estimatedConsumption)break;
  estimatedConsumption=next;
 }
 const sizingConsumption=hasRealConsumption?(stats.average??stats.billConsumption):estimatedConsumption;
 const monthlyConsumption=Array(12).fill(sizingConsumption);
 stats.history.forEach(h=>{monthlyConsumption[Number(h.period.slice(5))-1]=h.kwh;});
 const cipAtSizing=cipForBand(cip.municipality,cip.cipClass,sizingConsumption,cip.billCip);
 const cipPending=[...(cip.declaredDefault?['município e classe da CIP']:[]),...(cipAtSizing.status==='estimativa'||cipAtSizing.status==='provisorio'?['CIP (a confirmar na fatura)']:[])];
 const pendingFields=hasRealConsumption?[...(lead.tariff?[]:['tarifa']),...cipPending,'custos','irradiação (HSP)']:['fatura','consumo (kWh)','tarifa',...cipPending,'custos','irradiação (HSP)'];
 const received=new Date(receivedAt);
 return {...structuredClone(DEFAULT_INPUT),
  client:lead.name.trim(),city:lead.city.trim(),phone,email,
  billTotal:lead.billValue,billConsumption:stats.billConsumption,billReference:lead.billReference?.trim()??'',billReviewed:false,billAnalysis:null,billAnalyses:[],
  consumption:sizingConsumption,target:sizingConsumption,monthlyConsumption,detailedConsumption:stats.history.length===12,
  tariff:lead.tariff??DEFAULT_INPUT.tariff,tariffName:lead.distributor?.trim()||DEFAULT_INPUT.tariffName,
  tariffConfirmed:false,tariffSource:hasRealConsumption&&lead.tariff?`Conta de luz enviada pelo cliente${lead.billReference?` (referência ${lead.billReference.trim()})`:''}, confirmada por ele no atendimento`:'',
  lighting:cipAtSizing.value,cip,phase:lead.phase??DEFAULT_INPUT.phase,
  costsConfirmed:false,hspConfirmed:false,isSimulation:false,
  startYear:received.getFullYear(),startMonth:received.getMonth(),
  status:'Rascunho',crmStage:'novo',
  // As observações são texto do cliente; o contexto interno do lead vive em leadIntake e no aviso do editor.
  notes:'Valores sujeitos à vistoria e à confirmação das condições de instalação.',
  leadIntake:{source:lead.source,externalId:lead.externalId,billValue:lead.billValue,receivedAt,estimatedConsumption:!hasRealConsumption,pendingFields,municipality:cip.municipality,cipClass:cip.cipClass,cipStatus:cipAtSizing.status,cipDeclaredDefault:!!cip.declaredDefault,...(hasRealConsumption?{consumptionKwh:stats.billConsumption,...(stats.average?{averageConsumptionKwh:stats.average}:{}),...(lead.billReference?{billReference:lead.billReference.trim()}:{})}:{})},
 };
}
