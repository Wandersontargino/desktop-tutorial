import {clientSafeProject} from './admin-privacy.ts';
import type {SolarInput} from './solar.ts';
import type {BillReading} from './bill.ts';

// Token do link público: 32 bytes aleatórios em hexadecimal. Só o hash é persistido.
export function newShareToken():string{
 const bytes=crypto.getRandomValues(new Uint8Array(32));
 return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}
export async function shareTokenHash(token:string):Promise<string>{
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))).map(v=>v.toString(16).padStart(2,'0')).join('');
}
export function isShareToken(value:string):boolean{return /^[a-f0-9]{64}$/.test(value);}
export function shareExpired(expiresAt:string|null,now=new Date()):boolean{
 return !!expiresAt&&new Date(expiresAt).getTime()<=now.getTime();
}
// Fatura pública por lista de permissão: somente os números que a apresentação usa.
// Identificadores, endereço, classificação (ex.: Tarifa Social), itens detalhados
// (parcelamentos, multas), bases de impostos e notas do leitor ficam fora.
function publicBill(bill:BillReading|null|undefined):BillReading|null{
 if(!bill)return null;
 const empty:BillReading={...structuredClone(bill),
  client:'',document:'',consumerUnit:'',accountCode:'',address:'',classification:'',group:'',distributor:'',sourceFileName:'',
  notes:[],items:[],taxes:[],previousReading:'',currentReading:'',
  solar:bill.solar?{...bill.solar,meterReadings:[]}:undefined,
 };
 return empty;
}
const CLIENT_NOTES='Valores sujeitos à vistoria e à confirmação das condições de instalação.';
// Versão pública da proposta por lista de permissão: custos internos removidos pelo
// clientSafeProject e, além disso, endereço de instalação, contatos do cliente,
// documento, texto bruto da fatura, unidade consumidora, vínculos internos, dados de
// captação e anotações internas nunca entram no objeto serializado da página.
export function publicProposalData(input:SolarInput):SolarInput{
 const safe=clientSafeProject(input);
 return {...safe,
  document:'',phone:'',email:'',address:'',clientId:'',consumerUnit:'',billText:'',billFileName:'',
  notes:safe.leadIntake?CLIENT_NOTES:safe.notes,
  billAnalysis:publicBill(safe.billAnalysis),
  billAnalyses:(safe.billAnalyses??[]).map(b=>publicBill(b)!),
  solarComparison:safe.solarComparison?{bill:publicBill(safe.solarComparison.bill)!,fileName:''}:null,
  leadIntake:null,crmStage:undefined,
 };
}
// Prontidão para compartilhar: bloqueia rascunhos de lead ainda não conferidos,
// simulações demonstrativas e propostas encerradas.
export function shareBlockReason(input:SolarInput):string|null{
 if(input.status==='Arquivada')return 'Proposta arquivada não pode ser compartilhada.';
 if(input.status==='Perdida')return 'Proposta perdida não pode ser compartilhada.';
 if(input.isSimulation)return 'Simulação demonstrativa não pode ser compartilhada como proposta.';
 if(input.leadIntake?.estimatedConsumption&&!input.billReviewed)return 'Lead ainda não conferido: confirme a fatura e os custos antes de compartilhar.';
 return null;
}
export function shareWarning(input:SolarInput):string|null{
 if(!input.costsConfirmed||!input.tariffConfirmed)return 'Premissas ainda não confirmadas: a página pública exibirá os valores como estimativas preliminares.';
 return null;
}
