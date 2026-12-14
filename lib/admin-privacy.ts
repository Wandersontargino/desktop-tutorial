import {calculate,type SolarInput} from './solar.ts';
import {publicBill,publicBillComparison} from './client-bill-summary.ts';
// Versão da proposta para leitura só com a sessão de login, sem o
// desbloqueio interno (achado 6 da auditoria de 2026-12-12): um cookie de
// sessão roubado vale 12h, então a leitura sem admin devolve o mínimo para
// a apresentação — nome e cidade do cliente, totais e consumo para o
// cálculo — e nada de cadastro nem de documento de origem. Custos e margem
// já eram zerados; agora saem também telefone, e-mail, documento,
// endereço, unidade consumidora, o texto integral da conta e as análises
// completas da fatura (o texto integral é o maior dado pessoal do sistema).
// Quem precisa conferir a fatura desbloqueia a área interna.
// Exceção (14/12/2026, CS-2026-8B0827D4): a conta de referência e o resumo da
// comparação antes/depois atravessam na forma mínima (publicBill /
// publicBillComparison — os mesmos números do link público e do Raio-X:
// total, consumo, período, compensado, Fio B e CIP). Sem eles o documento
// que o cliente vê ("Ver proposta") mostrava "Fatura a informar" e tratava
// a conta real como "estimativa sem fatura". A análise completa (itens,
// histórico, leituras do medidor, saldos) continua fora, e a conta de
// comparação (solarComparison) é zerada — antes ela atravessava o spread
// com a fatura completa, incluindo conta contrato e unidade consumidora.
export function clientSafeProject(input:SolarInput):SolarInput{
 const p=structuredClone(input),c=calculate(p);
 return {...p,technicalArea:null,technicalFees:null,materials:p.materials?.map(r=>({...r,unitCost:null,includedInBase:true})),manualModules:c.modules,pricing:'kit',kitCost:c.price,moduleCost:0,inverterCost:0,labor:0,structure:0,electrical:0,engineering:0,freight:0,margin:0,taxes:0,commission:0,commissionBasis:'sale',minimumProfit:0,minimumNetMargin:0,discount:0,supplier:'',extras:p.extras.map(e=>({...e,unit:0})),phone:'',email:'',document:'',address:'',consumerUnit:'',billText:'',billAnalysis:publicBill(input.billAnalysis),billAnalyses:[],solarComparison:null,billComparison:publicBillComparison(input)};
}
export const ADMIN_KIND='admin_access';
export function publicRecord(record:{kind:string;data:any;[key:string]:any}){
 if(record.kind===ADMIN_KIND||record.kind==='quote')return null;
 if(record.kind==='proposal')return {...record,data:clientSafeProject(record.data)};
 if(record.kind==='settings')return {...record,data:{...record.data,defaultLabor:0,defaultMargin:0}};
 // Cadastro de cliente sem desbloqueio interno: só nome e cidade, para
 // identificar o cliente na lista. Documento, telefone, e-mail, endereço,
 // unidades consumidoras e valores de fatura exigem o desbloqueio.
 if(record.kind==='client')return {...record,data:{name:record.data?.name??'',city:record.data?.city??''}};
 return record;
}
