import type {SolarInput} from './solar';
import type {BillComparisonSummary,BillReading} from './bill';
import {comparisonDocuments} from './document-comparison.ts';
import {reproduceInvoice,sameBillCustomer} from './bill-reconciliation.ts';

// Fatura pública mínima (achado 12, ampliada 14/12/2026): só os números que o
// documento do cliente exibe — total, consumo, recorrente, quantidade
// tarifada, período (MM/AAAA), CIP total e, em sistema com solar, o consumo
// faturado e o compensado. Todo o resto — cliente, documento, unidade
// consumidora, conta contrato, vencimento, classificação e flag de Tarifa
// Social, histórico mês a mês, itens, tributos, notas do leitor, leituras do
// medidor e saldos de crédito solar — fica fora. O período, a CIP e o
// compensado já são exibidos no Raio-X ("Antes e depois, com as contas
// reais"); sem eles o documento não consegue mostrar a conta de referência
// nem a comparação antes/depois. Vive aqui (e não em proposal-share) porque
// a rota pública e o modo cliente usam o mesmo saneador;
// lib/proposal-share.ts reexporta as listas para o teste da permissão.
export const PUBLIC_BILL_FIELDS=['total','consumption','recurringTotal','nonRecurring','quantityKwh','hasSolar','solar','reference','lighting'] as const;
export const BLOCKED_BILL_DEFAULTS:Record<string,unknown>={
 sourceFileName:'',client:'',document:'',consumerUnit:'',accountCode:'',dueDate:'',
 tariff:0,fioB:0,distributor:'',address:'',notes:[],phase:0,group:'',classification:'',
 special:false,unitTariff:0,tariffWithoutTaxes:0,measuredKwh:0,freeKwh:0,items:[],taxes:[],
 history:[],netEnergy:0,effectiveAverage:0,reconciledTotal:0,reconciliationDifference:0,
 readingDays:0,previousReading:'',currentReading:'',
};
export function publicBill(bill:BillReading|null|undefined):BillReading|null{
 if(!bill)return null;
 // quantityKwh preserva o número exato da conta: quando a fatura é de Tarifa
 // Social (flag bloqueada), o cálculo interno usa o consumo, não a quantidade
 // tarifada — sem este ajuste a página pública divergiria da interna.
 const solar=bill.solar?{gridRegime:undefined,gridConsumption:0,injected:0,compensated:bill.solar.compensated,
  billedConsumption:bill.solar.billedConsumption,compensationDebit:0,injectionCredit:0,
  currentBalance:null,expiredCredits:null,history:[],meterReadings:[]}:undefined;
 return {...BLOCKED_BILL_DEFAULTS,total:bill.total,consumption:bill.consumption,
  recurringTotal:bill.recurringTotal,nonRecurring:bill.nonRecurring,
  quantityKwh:bill.special?bill.consumption:bill.quantityKwh,hasSolar:!!bill.hasSolar,
  reference:bill.reference,lighting:bill.lighting,solar} as BillReading;
}

/** Resumo exibível da comparação antes/depois, calculado a partir das faturas
 * completas (internas) e anexado às versões públicas da proposta. O documento
 * do cliente não relê itens nem históricos — que ficam fora da versão pública
 * — e por isso não conseguiria recompor Fio B, CIP ou a diferença; o resumo
 * carrega só os números já exibidos no Raio-X. Sem documentos, null. */
export function publicBillComparison(p:SolarInput):BillComparisonSummary|null{
 // O documento público nunca pode cair por uma fatura malformada: sem resumo,
 // a referência continua sendo exibida via billAnalysis e a comparação some.
 try{
  const d=clientBillSummary(p);
  if(!d.hasDocuments)return null;
  return {before:d.before?{reference:d.before.reference,total:d.before.total,consumption:d.before.consumption}:null,
   after:d.after?{reference:d.after.reference,total:d.after.total,compensatedKwh:d.after.solar?.compensated??0,
    fioB:d.observed?.fioB??null,lighting:d.observed?.lighting??d.after.lighting}:null,
   difference:d.difference,complete:d.complete};
 }catch{return null;}
}
/** Comparação para o documento: prefere o resumo já anexado à versão pública
 * (ou ao modo cliente); na prévia interna calcula a partir das faturas. */
export function proposalBillComparison(p:SolarInput):BillComparisonSummary|null{
 return p.billComparison??publicBillComparison(p);
}

const cents=(value:number)=>Math.round((value+Number.EPSILON)*100)/100;
const statements=(p:SolarInput)=>[p.billAnalysis,...p.billAnalyses??[],p.solarComparison?.bill].filter((b):b is BillReading=>!!b);

/** Only document amounts belong in the observed comparison. No simulated consumption is used. */
export function clientBillSummary(p:SolarInput){
 const documents=comparisonDocuments(p),{before,after}=documents;
 const charges=after&&documents.afterVerified?reproduceInvoice(after):null;
 const observed=charges&&after?{...charges,reference:after.reference,
  fioB:after.items.some(i=>/Uso da rede \/ Fio B/.test(i.label))?charges.fioB:null}:null;
 const sourceKey=JSON.stringify(statements(p).map(b=>[b.accountCode,b.consumerUnit,b.reference,b.hasSolar,b.total]));
 return {...documents,observed,sourceKey,hasDocuments:statements(p).length>0,
  difference:documents.complete?cents(before!.total-after!.total):null,
  recurringDifference:documents.complete?cents(before!.recurringTotal-after!.recurringTotal):null};
}

/** Attach another statement to the current draft without creating a different solar project. */
export function attachComparisonBill(p:SolarInput,bill:BillReading,fileName:string):SolarInput{
 const anchor=p.billAnalysis;
 if(!anchor||!sameBillCustomer(anchor,bill))throw new Error('Use uma fatura da mesma conta contrato ou unidade deste projeto.');
 if(!(bill.total>0&&bill.consumption>0))throw new Error('Confira o total e o consumo da fatura antes de vincular.');
 const key=(b:BillReading)=>`${b.reference}|${b.hasSolar}`,seen=new Set<string>(),bills:BillReading[]=[];
 for(const item of [anchor,bill,...statements(p).filter(b=>key(b)!==key(bill))]){
  if(!sameBillCustomer(anchor,item)||seen.has(key(item)))continue;
  bills.push(item);seen.add(key(item));
 }
 return {...p,billAnalyses:bills.slice(0,12),analysisView:'documents',
  solarComparison:bill.hasSolar?{bill,fileName}:p.solarComparison};
}

/** Reuse reviewed bills from this account's loaded proposals, without changing any saved record. */
export function withRelatedBills(p:SolarInput,proposals:SolarInput[]):SolarInput{
 const own=statements(p),anchor=p.billAnalysis??own[0];
 if(!anchor)return p;
 const bills:BillReading[]=[],seen=new Set<string>();let additions=0;
 for(const bill of own){if(bill!==anchor&&!sameBillCustomer(anchor,bill))continue;const key=`${bill.reference}|${bill.hasSolar}`;if(!seen.has(key)){bills.push(bill);seen.add(key);}}
 for(const proposal of proposals){
  if(!proposal.billReviewed)continue;
  for(const bill of statements(proposal)){
   const key=`${bill.reference}|${bill.hasSolar}`;
   if(seen.has(key)||!sameBillCustomer(anchor,bill))continue;
   bills.push(bill);seen.add(key);additions++;
  }
 }
 if(!additions)return p;
 const linked=comparisonDocuments({...p,billAnalyses:bills});
 const order=(b:BillReading)=>b.reference.slice(3)+b.reference.slice(0,2);
 const selected:BillReading[]=[],selectedKeys=new Set<string>();
 for(const bill of [p.billAnalysis,p.solarComparison?.bill,linked.before,linked.after,...bills.sort((a,b)=>order(b).localeCompare(order(a)))]){
  if(!bill||bill!==anchor&&!sameBillCustomer(anchor,bill))continue;const key=`${bill.reference}|${bill.hasSolar}`;
  if(selectedKeys.has(key))continue;selected.push(bill);selectedKeys.add(key);
 }
 // The import contract allows twelve statements. Original records retain the full history.
 return {...p,billAnalyses:selected.slice(0,12)};
}
