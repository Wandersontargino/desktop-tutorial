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
function publicBill(bill:BillReading|null|undefined):BillReading|null{
 if(!bill)return null;
 const clean=structuredClone(bill);
 clean.document='';clean.consumerUnit='';clean.accountCode='';clean.address='';clean.sourceFileName='';
 return clean;
}
// Versão pública da proposta: remove custos internos (clientSafeProject) e identificadores
// que o cliente não precisa expor em um link compartilhável (documento, texto bruto da
// fatura, unidade consumidora, vínculos internos e dados de captação).
export function publicProposalData(input:SolarInput):SolarInput{
 const safe=clientSafeProject(input);
 return {...safe,
  document:'',phone:'',email:'',clientId:'',consumerUnit:'',billText:'',billFileName:'',
  billAnalysis:publicBill(safe.billAnalysis),
  billAnalyses:(safe.billAnalyses??[]).map(b=>publicBill(b)!),
  solarComparison:safe.solarComparison?{bill:publicBill(safe.solarComparison.bill)!,fileName:''}:null,
  leadIntake:null,crmStage:undefined,
 };
}
