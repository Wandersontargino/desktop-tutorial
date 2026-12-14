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
// Expiração padrão do link público em dias (achado 13): sem prazo informado,
// o link nasce com 30 dias. Links antigos sem expiração continuam válidos até
// expurgo futuro com aviso ao dono (ver docs/SEGURANCA-PROPOSTAS.md).
export const DEFAULT_SHARE_EXPIRY_DAYS=30;

// ---------------------------------------------------------------------------
// Objeto público da proposta (achado 12): lista de permissão explícita.
// O objeto serializado na página pública /p/[token] e no PDF é CONSTRUÍDO
// campo a campo a partir destas listas — nada do objeto interno atravessa por
// cópia. Toda chave de SolarInput precisa estar em PUBLIC_PROPOSAL_FIELDS
// (copiada, com higienização quando indicada) ou em BLOCKED_PROPOSAL_DEFAULTS
// (valor seguro fixo). Uma chave nova no tipo sem decisão explícita quebra o
// teste de classificação (tests/proposal-public-allowlist.test.mjs).
// ---------------------------------------------------------------------------
export const PUBLIC_PROPOSAL_FIELDS=[
 // Identificação exibida e números que calculate()/financialComparison() usam
 // para reproduzir preço, parcelas, geração e conta atual na página pública.
 'client','city','scope','validity','projectMode','systemType','startMonth','referenceMode',
 'consumption','target','monthlyConsumption','detailedConsumption','useLoadConsumption',
 'reservePct','autoTarget','criticalMonth','consumptionScenario','futureConsumption',
 'hsp','pr','shade','moduleW','moduleArea','manualModules','inverterKw','phase','selfUse',
 'tariff','fioB','tariffConfirmed','tariffValidUntil','lighting','otherFixed','startYear',
 'cip','regime','post2028','pricing','kitCost','costsConfirmed','hspConfirmed','billReviewed',
 'downPayment','months','interest','financeFees','inflation','degradation','maintenance',
 'discountRate','replacementYear','replacementCost',
 // Aninhados com higienização própria (ver abaixo): cargas sem nomes,
 // fatura mínima, detalhes da proposta sem condições de pagamento, ajustes
 // só com fator/valor + confirmação, extras e materiais sem custo unitário.
 'loads','billAnalysis','billAnalyses','solarComparison','proposalDetails',
 'billingAdjustment','compensationTax','calibratedCredit','systemReference','extras','materials',
 // Observações exibidas: sempre o texto genérico (o campo interno pode ter
 // anotações do dono; condições comerciais vão em escopo/detalhes).
 'notes',
] as const;
// Campos bloqueados com o valor seguro fixo. Custos, margem, comissão e
// identificadores já eram zerados por clientSafeProject; aqui a lista é a
// garantia estrutural: mesmo que clientSafeProject mude, nada atravessa.
export const BLOCKED_PROPOSAL_DEFAULTS:Record<string,unknown>={
 proposalCover:'illustration',referenceBasis:'last',sizingBasis:'last',comparisonBasis:'invoice',analysisView:undefined,
 fioBReference:null,fiscal:null,recurringCharges:null,
 phone:'',email:'',document:'',address:'',clientId:'',
 isSimulation:false,existingSystemKwp:0,existingGenerationMonthly:0,
 billReference:'',consumerUnit:'',billTotal:0,billConsumption:0,billText:'',billFileName:'',
 tariffName:'',tariffSource:'',kitDescription:'',supplier:'',
 moduleCost:0,inverterCost:0,labor:0,structure:0,electrical:0,engineering:0,freight:0,
 margin:0,taxes:0,commission:0,commissionBasis:'sale',minimumProfit:0,minimumNetMargin:0,discount:0,
 status:'Rascunho',leadIntake:null,
 inverterReadings:undefined,selfUseBasis:null,generationSuggestion:null,technicalFees:null,technicalArea:null,
 crmStage:undefined,
};
// Fatura pública mínima: só os números que financialComparison() precisa para
// reproduzir a conta atual (total, consumo, recorrente, quantidade tarifada e,
// em sistema com solar, o consumo faturado). Todo o resto — cliente, documento,
// unidade consumidora, referência/vencimento, classificação e flag de Tarifa
// Social, histórico mês a mês, itens, tributos, notas do leitor, leituras do
// medidor e saldos de crédito solar — fica fora.
export const PUBLIC_BILL_FIELDS=['total','consumption','recurringTotal','nonRecurring','quantityKwh','hasSolar','solar'] as const;
export const BLOCKED_BILL_DEFAULTS:Record<string,unknown>={
 sourceFileName:'',client:'',document:'',consumerUnit:'',accountCode:'',reference:'',dueDate:'',
 lighting:0,tariff:0,fioB:0,distributor:'',address:'',notes:[],phase:0,group:'',classification:'',
 special:false,unitTariff:0,tariffWithoutTaxes:0,measuredKwh:0,freeKwh:0,items:[],taxes:[],
 history:[],netEnergy:0,effectiveAverage:0,reconciledTotal:0,reconciliationDifference:0,
 readingDays:0,previousReading:'',currentReading:'',
};
function publicBill(bill:BillReading|null|undefined):BillReading|null{
 if(!bill)return null;
 // quantityKwh preserva o número exato da conta: quando a fatura é de Tarifa
 // Social (flag bloqueada), o cálculo interno usa o consumo, não a quantidade
 // tarifada — sem este ajuste a página pública divergiria da interna.
 const solar=bill.solar?{gridRegime:undefined,gridConsumption:0,injected:0,compensated:0,
  billedConsumption:bill.solar.billedConsumption,compensationDebit:0,injectionCredit:0,
  currentBalance:null,expiredCredits:null,history:[],meterReadings:[]}:undefined;
 return {...BLOCKED_BILL_DEFAULTS,total:bill.total,consumption:bill.consumption,
  recurringTotal:bill.recurringTotal,nonRecurring:bill.nonRecurring,
  quantityKwh:bill.special?bill.consumption:bill.quantityKwh,hasSolar:!!bill.hasSolar,solar} as BillReading;
}
// Inventário de equipamentos sem os nomes: só os números entram no cálculo de
// consumo por cargas; "Geladeira duplex", "Ar-condicionado 12.000 BTU" e
// demais itens da casa não atravessam.
function publicLoads(loads:SolarInput['loads']){
 return (loads??[]).map(l=>({id:'',name:'',quantity:l.quantity,watts:l.watts,hours:l.hours,days:l.days,duty:l.duty}));
}
function publicProposalDetails(t:SolarInput['proposalDetails']){
 if(!t)return null;
 const {moduleBrand,inverterBrand,moduleWarranty,inverterWarranty,installationWarranty,performanceWarranty,delivery,exclusions,support}=t;
 return {moduleBrand,inverterBrand,moduleWarranty,inverterWarranty,installationWarranty,performanceWarranty,delivery,exclusions,support,paymentTerms:''};
}
// Ajustes e referências: só fator/valor e confirmação. Textos de fonte
// ("Fatura 10/2026…", "KB 21…") e condições de pagamento ficam fora.
function publicBillingAdjustment(a:SolarInput['billingAdjustment']){
 return a?{factor:a.factor,reference:'',source:'',confirmed:a.confirmed}:a??null;
}
function publicCompensationTax(c:SolarInput['compensationTax']){
 return c?{perKwh:c.perKwh,source:'',reference:'',confirmed:c.confirmed}:c??null;
}
// Base de crédito calibrada (§8.3): só kWh, meses e confirmação atravessam;
// a fonte (referência da fatura) fica fora, como nos demais ajustes.
function publicCalibratedCredit(c:SolarInput['calibratedCredit']){
 return c?{kwh:c.kwh,months:c.months,source:'',reference:'',confirmed:c.confirmed}:c??null;
}
function publicSystemReference(r:SolarInput['systemReference']){
 return r?{modules:r.modules,moduleW:r.moduleW,inverterKw:r.inverterKw,monthlyKwh:r.monthlyKwh,investment:r.investment,source:'',paymentTerms:''}:r??null;
}
const CLIENT_NOTES='Valores sujeitos à vistoria e à confirmação das condições de instalação.';
// Versão pública da proposta por lista de permissão: o objeto é montado campo
// a campo; nenhuma chave do objeto interno chega ao HTML da página pública
// sem estar em PUBLIC_PROPOSAL_FIELDS.
export function publicProposalData(input:SolarInput):SolarInput{
 const safe=clientSafeProject(input);
 const out={...BLOCKED_PROPOSAL_DEFAULTS} as unknown as SolarInput;
 for(const key of PUBLIC_PROPOSAL_FIELDS)(out as unknown as Record<string,unknown>)[key]=(safe as unknown as Record<string,unknown>)[key];
 out.notes=CLIENT_NOTES;
 out.loads=publicLoads(safe.loads);
 // A fatura mínima sai do objeto ORIGINAL, não do clientSafeProject: ele
 // zera billAnalysis para a leitura só com sessão (achado 6), e a página
 // pública precisa dos números da conta atual (total/consumo/recorrente).
 out.billAnalysis=publicBill(input.billAnalysis);
 out.billAnalyses=[];
 out.solarComparison=null;
 out.proposalDetails=publicProposalDetails(safe.proposalDetails);
 out.billingAdjustment=publicBillingAdjustment(safe.billingAdjustment);
 out.compensationTax=publicCompensationTax(safe.compensationTax);
 out.calibratedCredit=publicCalibratedCredit(safe.calibratedCredit);
 out.systemReference=publicSystemReference(safe.systemReference);
 out.extras=(safe.extras??[]).map(e=>({...e,unit:0}));
 out.materials=safe.materials?safe.materials.map(m=>({...m,unitCost:null,includedInBase:true})):safe.materials;
 out.leadIntake=null;
 out.crmStage=undefined;
 return out;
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
