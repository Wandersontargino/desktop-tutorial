import type {FiscalConfig,RecurringCharge} from './fiscal';
import type {BillComparisonSummary,BillReading} from './bill';
import {calculateFinancing} from './financing.ts';
import type {OfficialFioB} from './official-fio-b';
import {commissionBreakdown,priceForMargin,type CommissionBasis} from './commission.ts';
import {technicalAreaEstimate} from './technical-area.ts';
import {technicalCostSummary,type TechnicalFee} from './technical-costs.ts';
import {materialCostSummary,type MaterialItem} from './materials.ts';
import {cipConfigFor,cipForBand,resolveCip,cipStatusLabel,cipPostRuleLabel,type CipConfig,type CipClass} from './cip.ts';
export type {CipConfig,CipClass} from './cip.ts';
export type Extra={id:string;name:string;quantity:number;unit:number};
export type Load={id:string;name:string;quantity:number;watts:number;hours:number;days:number;duty:number};
export const loadConsumption=(loads:Load[])=>loads.reduce((s,l)=>s+l.quantity*l.watts/1000*l.hours*l.days*l.duty/100,0);
export type CrmStage='novo'|'contato'|'proposta_enviada'|'negociacao'|'ganho'|'perdido';
export type LeadSource='simulador'|'quiz'|'direct'|'whatsapp'|'manual';
export type LeadIntakeInfo={source:LeadSource;externalId:string;billValue:number;receivedAt:string;estimatedConsumption:boolean;pendingFields:string[];consumptionKwh?:number;averageConsumptionKwh?:number;billReference?:string;municipality?:string;cipClass?:CipClass;cipStatus?:string;cipDeclaredDefault?:boolean};
export type SolarInput={
 inverterReadings?:{reference:string;start:string;end:string;generationKwh:number;source:string;confirmed:boolean}[];
 selfUseBasis?:{kind:'assumption'|'inverter';percent:number;source:string;reference:string;confirmed:boolean}|null;
 billingAdjustment?:{factor:number;reference:string;source:string;confirmed:boolean}|null;
 proposalCover?:'illustration'|'solar-photo'|'portfolio';
 referenceBasis?:'last'|'average'|'peak';
 sizingBasis?:'last'|'average'|'peak'|'manual';
 systemType?:'on-grid'|'hybrid'|'off-grid';materials?:MaterialItem[]|null;
 technicalFees?:TechnicalFee[]|null;
 consumptionScenario?:'current'|'project'|'manual';futureConsumption?:number|null;
 technicalArea?:{lengthM:number|null;widthM:number|null;allowancePct:number;availableM2:number|null;source:string}|null;
 proposalDetails?:{moduleBrand:string;inverterBrand:string;moduleWarranty:string;inverterWarranty:string;installationWarranty:string;performanceWarranty:string;delivery:string;exclusions:string;support:string;paymentTerms:string}|null;
 analysisView?:'documents'|'projection';
 generationSuggestion?:{baseMonthlyKwh:number;reservePct:number;monthlyKwh:number;source:string}|null;
 referenceMode?:boolean;
 systemReference?:{modules:number;moduleW:number;inverterKw:number;monthlyKwh:number;investment:number;source:string;paymentTerms:string}|null;
 startMonth?:number;
 solarComparison?:{bill:BillReading;fileName:string}|null;
 // Resumo exibível das contas reais (ver lib/bill.ts): só existe nas versões
 // públicas / modo cliente, pré-calculado a partir das faturas completas.
 // A prévia interna calcula na hora (proposalBillComparison).
 billComparison?:BillComparisonSummary|null;
 compensationTax?:{perKwh:number;source:string;reference:string;confirmed:boolean}|null;
 // Base de crédito calibrada pela fatura GD2 (§8.3 da análise Fio B Vasco,
 // 13/12/2026): média de 12 meses do compensado observado — ou o compensado
 // do mês de referência, quando houver só 1 fatura. Só existe quando o dono
 // aplica as despesas observadas da fatura (observedProjectionCharges); sem
 // ela, vale o modelo (autoconsumo 35% + reserva 30%).
 calibratedCredit?:{kwh:number;months:number;source:string;reference:string;confirmed:boolean}|null;
 fioBReference?:(OfficialFioB&{taxFactor:number;taxBillReference:string})|null;
 comparisonBasis?:'invoice'|'annual';fiscal?:FiscalConfig|null;recurringCharges?:RecurringCharge[]|null;
 client:string;phone:string;email:string;document:string;city:string;address:string;clientId?:string;loads:Load[];useLoadConsumption:boolean;
 billAnalyses?:BillReading[];projectMode?:'new'|'expansion';isSimulation?:boolean;existingSystemKwp?:number;existingGenerationMonthly?:number;
 reservePct:number;autoTarget:boolean;criticalMonth:boolean;billReference:string;consumerUnit:string;billTotal:number;billConsumption:number;billText:string;billFileName:string;billReviewed:boolean;billAnalysis:BillReading|null;
 consumption:number;target:number;monthlyConsumption:number[];detailedConsumption:boolean;
 hsp:number[];pr:number;shade:number;moduleW:number;moduleArea:number;manualModules:number;inverterKw:number;phase:number;selfUse:number;
 tariffName:string;tariff:number;fioB:number;tariffConfirmed:boolean;tariffSource:string;tariffValidUntil:string;lighting:number;otherFixed:number;startYear:number;
 cip?:CipConfig|null;
 regime:'transition'|'legacy';post2028:number;pricing:'components'|'kit';moduleCost:number;inverterCost:number;kitCost:number;
 supplier:string;kitDescription:string;costsConfirmed:boolean;labor:number;structure:number;electrical:number;engineering:number;freight:number;extras:Extra[];
 margin:number;taxes:number;commission:number;commissionBasis?:CommissionBasis;minimumProfit?:number;minimumNetMargin?:number;discount:number;downPayment:number;months:number;interest:number;financeFees:number;
 inflation:number;degradation:number;maintenance:number;discountRate:number;replacementYear:number;replacementCost:number;validity:number;
 notes:string;scope:string;status:string;hspConfirmed:boolean;
 crmStage?:CrmStage;leadIntake?:LeadIntakeInfo|null;
};
export const MONTHS=['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
export const DAYS=[31,28,31,30,31,30,31,31,30,31,30,31];
export const DEFAULT_INPUT:SolarInput={
 proposalCover:'illustration',referenceBasis:'last',
 referenceMode:false,systemReference:null,
 startMonth:0,
 solarComparison:null,compensationTax:null,billComparison:null,
 calibratedCredit:null,
 fioBReference:null,
 comparisonBasis:'invoice',fiscal:null,recurringCharges:null,client:'',phone:'',email:'',document:'',city:'Ananindeua • PA',address:'',clientId:'',loads:[],useLoadConsumption:false,billAnalyses:[],projectMode:'new',isSimulation:false,existingSystemKwp:0,existingGenerationMonthly:0,
 reservePct:30,autoTarget:true,criticalMonth:false,billReference:'',consumerUnit:'',billTotal:0,billConsumption:0,billText:'',billFileName:'',billReviewed:false,billAnalysis:null,
 consumption:1000,target:1300,monthlyConsumption:Array(12).fill(1000),detailedConsumption:false,
 hsp:[4.3,4.1,4.2,4.3,4.6,4.8,5.1,5.4,5.4,5.3,5.0,4.6],pr:80,shade:0,moduleW:610,moduleArea:2.7,manualModules:0,inverterKw:8,phase:30,selfUse:35,
 tariffName:'Equatorial Pará',tariff:1.326789,fioB:0.482465,tariffConfirmed:false,tariffSource:'REH ANEEL 3.608/2026 (KB 26): tarifa B1 sem tributos R$ 1,04322/kWh; gross-up 1,271821 (ICMS 19% + PIS 0,4231% + COFINS 1,9495% da fatura 10/2026 — PIS/COFINS variam mês a mês) → R$ 1,326789/kWh com tributos; Fio B integral R$ 0,37935 sem tributos (R$ 0,482465 com tributos; parcela 2026 R$ 0,28948); tributos SCEE derivados da fatura GD2 10/2026; CIP pelo motor municipal (alíquota × B4a R$ 573,77). Conferir na fatura do cliente.',tariffValidUntil:'2027-08-06',lighting:142.52,otherFixed:0,startYear:2026,regime:'transition',post2028:100,
 cip:cipConfigFor('Ananindeua','residencial'),
 pricing:'components',moduleCost:390,inverterCost:4200,kitCost:12000,supplier:'',kitDescription:'',costsConfirmed:false,labor:110,structure:75,electrical:800,engineering:1000,freight:450,extras:[],
 margin:25,taxes:0,commission:0,discount:0,downPayment:0,months:84,interest:1.49,financeFees:0,inflation:4,degradation:0.5,maintenance:0.5,discountRate:8,replacementYear:12,replacementCost:4000,validity:15,
 notes:'Valores sujeitos à vistoria e à confirmação das condições de instalação.',scope:'Projeto e homologação; fornecimento de equipamentos; instalação; materiais elétricos previstos; configuração do monitoramento.',status:'Rascunho',hspConfirmed:false,
 leadIntake:null,
};
export function fioFactor(year:number,regime:string,post2028:number){
 if(regime==='legacy'&&year<=2045)return 0;
 if(year<=2022)return 0;
 if(year<=2028)return Math.min(0.9,(year-2022)*0.15);
 return post2028/100;
}
// CIP (iluminação pública) pelo motor municipal (lib/cip.ts): alíquota da
// faixa × B4a vigente (REH 3.608/2026), com tabela legal, provisória rotulada
// ou estimativa declarada conforme o município (KB 24–26). Mantida a
// assinatura histórica para os chamadores existentes.
export function cipForConsumption(monthlyKwh:number,municipality='Ananindeua',cipClass:CipClass='residencial',billCip?:number|null){
 return cipForBand(municipality,cipClass,monthlyKwh,billCip).value;
}
export {resolveCip};
// Tributos sobre o benefício SCEE (GD2): o benefício da compensação é
// creditado sem tributos e os tributos incidem sobre ele — na fatura real
// GD2 de 10/2026 (KB 21, Cliente B, bifásico): Benefício Bruto R$ 649,80,
// Líquido R$ 511,96; a diferença de R$ 137,84 é exatamente ICMS+PIS/COFINS do
// bruto (0,1379/kWh compensado). A base do benefício por kWh é o preço de
// compensação menos a parcela Fio B, ou seja tarifa − 2×parcela (valores com
// tributos); a parcela tributária é 0,21207 (KB 26: com a tarifa vigente,
// 2026: R$ 0,15859/kWh · 2027: R$ 0,12790 · 2028: R$ 0,09720). Sem encargo
// informado no projeto, usa-se esta derivação como hipótese a conferir na
// fatura do cliente; no regime legacy (GD1) a fatura real não mostra o
// encargo (compensação líquida zero), então vale zero.
export function compensationTaxPerKwh(p:SolarInput,year:number){
 if(p.compensationTax)return Math.max(0,p.compensationTax.perKwh);
 if(p.regime==='legacy')return 0;
 const factor=fioFactor(year,p.regime,p.post2028);
 return Math.max(0,p.tariff-2*p.fioB*factor)*0.21207;
}
export function monthlyBill(consumption:number,generation:number,p:SolarInput,year:number,escalation=1,openingCredits=0){
 const direct=Math.min(consumption,generation*p.selfUse/100),imported=Math.max(0,consumption-direct),injected=Math.max(0,generation-direct);
 const adjustment=p.billingAdjustment?.factor??1,billableImported=imported*adjustment;
 // Base de crédito calibrada pela fatura GD2 (§8.3): o compensado observado
 // (média de 12 meses, ou o mês de referência com 1 fatura só) substitui o
 // crédito modelado. A casa real compensa ~100% do retirado; o modelo
 // (autoconsumo 35% + reserva) travava o crédito em ~54,5% do consumo e
 // subestimava o Fio B. A base não é limitada pelo retirado modelado: o
 // retirado modelado herda o mesmo autoconsumo assumido, e a fatura real
 // mostra compensação acima dele (créditos acumulados e outra UC). Sem
 // fatura GD2 aplicada, vale o modelo atual.
 const calibratedKwh=p.calibratedCredit&&p.calibratedCredit.kwh>0?p.calibratedCredit.kwh:null;
 // A distribuidora compensa até o consumo retirado. O custo de
 // disponibilidade (mínimo da ligação × tarifa) é piso da energia quando há
 // consumo líquido positivo abaixo do mínimo; quando a compensação SCEE
 // cobre todo o consumo retirado no GD2, a fatura real de 10/2026 (KB 21)
 // não lança item de disponibilidade — cobram-se a parcela Fio B e os
 // tributos do benefício sobre os kWh compensados. No GD1 (legacy) o piso
 // clássico permanece.
 const credit=calibratedKwh!==null?calibratedKwh:Math.min(injected+Math.max(0,openingCredits),billableImported),uncovered=Math.max(0,billableImported-credit);
 const energy=uncovered*p.tariff*escalation,grid=credit*p.fioB*escalation*fioFactor(year,p.regime,p.post2028),floor=p.phase*p.tariff*escalation;
 const compensationTax=credit*compensationTaxPerKwh(p,year)*escalation;
 const energyTerm=p.regime!=='legacy'&&credit>0&&uncovered<=0?0:Math.max(floor,energy);
 // CIP mês a mês pelo motor municipal: faixa pré-solar pelo consumo faturado;
 // pós-solar pela regra do município (Ananindeua: retirado do mês; Santarém:
 // consumo total; demais: mesma faixa, conservador). A B4a só muda na REH
 // anual, por isso a CIP não acompanha o reajuste tarifário da projeção.
 const cip=resolveCip(p.cip,p.lighting,consumption*adjustment,billableImported,consumption*adjustment);
 const fixed=cip.after.value+p.otherFixed,fixedBefore=cip.before.value+p.otherFixed,after=energyTerm+grid+compensationTax+fixed,before=Math.max(floor,consumption*adjustment*p.tariff*escalation)+fixedBefore;
 return {before,after,savings:before-after,direct,imported,billableImported,meterAdjustmentKwh:imported-billableImported,injected,credit,uncovered,surplus:Math.max(0,injected-credit),grid,compensationTax,energy,floor,floorComplement:energyTerm-energy,fixed,fixedBefore,cipBefore:cip.before.value,cipAfter:cip.after.value,cip,
  openingCredits,closingCredits:Math.max(0,openingCredits+injected-credit),creditsUsed:Math.min(openingCredits,credit)};
}
export function simulateEnergyYears(consumption:number[],generation:number[],p:SolarInput,years=25){
 const lots:{amount:number;created:number}[]=[],startMonth=p.startMonth??0;
 const result=[];
 for(let offset=0;offset<years;offset++){
  const escalation=(1+p.inflation/100)**offset,degradation=(1-p.degradation/100)**offset;
  const bills=[];
  for(let step=0;step<12;step++){
   const serial=offset*12+step,month=(startMonth+step)%12,calendarYear=p.startYear+offset+Math.floor((startMonth+step)/12);
   let expiredCredits=0;while(lots.length&&serial-lots[0].created>=60)expiredCredits+=lots.shift()!.amount;
   const opening=lots.reduce((sum,l)=>sum+l.amount,0),b=monthlyBill(consumption[month],generation[month]*degradation,p,calendarYear,escalation,opening);
   lots.push({amount:b.injected,created:serial});let used=b.credit;
   while(used>.0000001&&lots.length){const taken=Math.min(used,lots[0].amount);lots[0].amount-=taken;used-=taken;if(lots[0].amount<.0000001)lots.shift();}
   bills.push({...b,closingCredits:lots.reduce((sum,l)=>sum+l.amount,0),expiredCredits,month,calendarYear});
  }
  result.push(bills);
 }
 return result;
}
export function calculate(p:SolarInput){
 if(p.referenceMode&&p.systemReference){const r=p.systemReference;p={...p,manualModules:r.modules,moduleW:r.moduleW,inverterKw:r.inverterKw,autoTarget:false,target:r.monthlyKwh};}
 const estimatedLoad=loadConsumption(p.loads||[]);
 const consumption=MONTHS.map((_,i)=>p.useLoadConsumption?estimatedLoad:p.detailedConsumption?p.monthlyConsumption[i]:p.consumption);
 const avgConsumption=consumption.reduce((a,b)=>a+b,0)/12;
 const target=p.autoTarget?avgConsumption*(1+(p.reservePct||0)/100):p.target;
 const yieldPerKwp=p.hsp.reduce((s,h,i)=>s+h*DAYS[i],0)*p.pr/100*(1-p.shade/100);
 const monthYield=p.hsp.map((h,i)=>p.moduleW/1000*h*DAYS[i]*p.pr/100*(1-p.shade/100));
 const suggested=Math.max(1,Math.ceil(p.criticalMonth?Math.max(...monthYield.map((v,i)=>(p.autoTarget?consumption[i]*(1+p.reservePct/100):target)/v)):target*12/(p.moduleW/1000*yieldPerKwp)));
 const baseModules=Math.max(1,Math.ceil(p.criticalMonth?Math.max(...monthYield.map((v,i)=>consumption[i]/v)):avgConsumption*12/(p.moduleW/1000*yieldPerKwp))),modules=p.manualModules>0?p.manualModules:suggested,kwp=modules*p.moduleW/1000;
 const physicalGeneration=p.hsp.map((h,i)=>kwp*h*DAYS[i]*p.pr/100*(1-p.shade/100)),physicalMonthlyGeneration=physicalGeneration.reduce((a,b)=>a+b,0)/12;
 const reference=p.referenceMode?p.systemReference:null;
 const generation=reference?physicalGeneration.map(v=>v*reference.monthlyKwh/physicalMonthlyGeneration):physicalGeneration,annualGeneration=generation.reduce((a,b)=>a+b,0);
 const equipment=p.pricing==='kit'?p.kitCost:modules*p.moduleCost+p.inverterCost,labor=modules*p.labor,structure=modules*p.structure;
 const technicalCosts=technicalCostSummary(p),materialCosts=materialCostSummary(p);
 const extras=p.extras.reduce((s,e)=>s+e.quantity*e.unit,0),cost=equipment+labor+structure+p.electrical+p.engineering+p.freight+extras+technicalCosts.extra+materialCosts.extra;
 const listPrice=priceForMargin(cost,p.margin,p.taxes,p.commission,p.commissionBasis),price=reference?reference.investment:listPrice*(1-p.discount/100),commission=commissionBreakdown(price,cost,p.taxes,p.commission,p.commissionBasis),{profit,actualMargin}=commission;
 const scenario=p.consumptionScenario??'current';
 const projectedAverage=scenario==='project'?target:scenario==='manual'?(p.futureConsumption??avgConsumption):avgConsumption;
 const projectedConsumption=consumption.map(v=>avgConsumption>0?v*projectedAverage/avgConsumption:projectedAverage);
 const technicalArea=technicalAreaEstimate(p,modules);
 const energyYears=simulateEnergyYears(projectedConsumption,generation,p),bills=energyYears[0],yearlySavings=bills.reduce((s,b)=>s+b.savings,0),before=bills.reduce((s,b)=>s+b.before,0)/12,after=bills.reduce((s,b)=>s+b.after,0)/12;
 let accumulated=-price,npv=-price,payback:number|null=null;
 const annual=[{year:0,calendarYear:p.startYear-1,savings:0,maintenance:0,replacement:0,net:0,accumulated:-price,beforeCost:0,afterCost:0,fioCost:0}];
 for(let year=1;year<=25;year++){
  const escalation=(1+p.inflation/100)**(year-1),degradation=(1-p.degradation/100)**(year-1),calendarYear=p.startYear+year-1;
  const yearBills=energyYears[year-1];
  const savings=yearBills.reduce((s,b)=>s+b.savings,0),beforeCost=yearBills.reduce((s,b)=>s+b.before,0),afterCost=yearBills.reduce((s,b)=>s+b.after,0),fioCost=yearBills.reduce((s,b)=>s+b.grid,0),maintenance=price*p.maintenance/100*escalation,replacement=year===p.replacementYear?p.replacementCost*escalation:0,net=savings-maintenance-replacement,previous=accumulated;
  accumulated+=net;if(payback===null&&accumulated>=0&&net>0)payback=(year-1)+(-previous)/net;
  npv+=net/(1+p.discountRate/100)**year;
  annual.push({year,calendarYear,savings,maintenance,replacement,net,accumulated,beforeCost,afterCost,fioCost});
 }
 const {down,principal,installment,totalFinanced}=calculateFinancing(price,p.downPayment,p.months,p.interest,p.financeFees);
 const warnings:string[]=[];
 if(p.systemType&&p.systemType!=='on-grid')warnings.push('A projeção de fatura e Fio B deste simulador atende sistemas on-grid. Sistema híbrido ou off-grid exige estudo de baterias e operação; os custos mensais não estão validados para essa configuração.');
 if(materialCosts.pending.length)warnings.push('Há materiais com quantidade informada e especificação ou preço de compra pendente. Conferir a cotação e o projeto executivo.');
 if(technicalCosts.pending.length)warnings.push('Custos de engenharia, ART ou conexão pendentes; o orçamento interno ainda precisa de conferência.');
 if(technicalArea.fits===false)warnings.push(`Área disponível insuficiente nesta estimativa: faltam ${num(technicalArea.shortageM2!,1)} m². Rever quantidade de módulos ou local de instalação.`);
 if(technicalArea.fits===null)warnings.push('Área disponível não informada. A área técnica estimada depende das dimensões do módulo, disposição, recuos e vistoria estrutural.');
 if(scenario!=='current')warnings.push('Consumo futuro informado como hipótese. A comparação com a conta atual envolve quantidades de energia diferentes; confira também o cenário sem solar para a mesma demanda futura.');
 if(reference)warnings.push('Cenário de referência contratual: geração informada, não medida, distribuída pelo perfil solar do cenário. Investimento do contrato, sem inferir custo interno ou quitação.');
 if(!p.tariffConfirmed)warnings.push('Confira a tarifa efetiva e o Fio B na fatura ou tabela oficial.');
 if(p.cip&&p.cip.mode==='auto'){
  const cipSample=bills[0]?.cip;
  if(p.cip.declaredDefault)warnings.push('Município/classe da CIP assumidos por ausência no cadastro (Ananindeua/residencial) — confirmar com o cliente antes da proposta final.');
  if(cipSample&&cipSample.status==='estimativa')warnings.push(`CIP de ${cipSample.municipality} sem tabela legal localizada: estimativa declarada pelo molde Belém-grupo (alíquota × B4a vigente). Confirmar o valor na fatura do cliente.`);
  if(cipSample&&cipSample.status==='provisorio')warnings.push(`CIP de ${cipSample.municipality} provisória (simulação % × B4a), a confirmar com o município. Confirmar o valor na fatura do cliente.`);
  if(cipSample&&cipSample.status==='legal-ressalva')warnings.push(`CIP de ${cipSample.municipality} pela tabela legal localizada, com ressalva de alteração posterior a confirmar. Confirmar o valor na fatura do cliente.`);
  if(cipSample&&cipSample.postRule==='retirado')warnings.push(`CIP de ${cipSample.municipality}: faixa pós-solar pelo consumo retirado da rede em cada mês (evidência de fatura GD2 real); o solar pode baixar a faixa da iluminação pública. A regra varia por município.`);
  if(cipSample&&cipSample.postRule==='consumo-total')warnings.push(`CIP de ${cipSample.municipality}: a lei cobra pelo consumo total, desconsiderando créditos — o solar não baixa a faixa da iluminação pública neste município.`);
  if(cipSample&&cipSample.status==='fatura')warnings.push(`CIP de ${cipSample.municipality} pelo valor real da fatura do cliente (município sem tabela localizada), mantida dos dois lados da conta.`);
 }
 if(p.billFileName&&!p.tariffConfirmed&&p.fioB===0&&p.regime!=='legacy')warnings.push('Fio B ainda não informado: o custo com solar é parcial, a economia é um limite superior e o retorno precisa ser recalculado após conferir essa componente.');
 if(p.billFileName&&bills.some(b=>b.credit>0)&&!p.compensationTax)warnings.push('Tributos SCEE sobre a compensação estimados pela referência da fatura real GD2 10/2026 (KB 21); confira o encargo na fatura do cliente. Uma alíquota de zero exige confirmação expressa.');
 if(!p.costsConfirmed)warnings.push('Equipamentos e serviços usam custos de referência; confirme as cotações.');
 if(!p.hspConfirmed)warnings.push('O perfil solar é ilustrativo. Valide a irradiação do local e as perdas na vistoria.');
 if(p.tariffValidUntil&&p.tariffValidUntil<new Date().toISOString().slice(0,10))warnings.push('A vigência cadastrada da tarifa terminou. Atualize os valores.');
 if(kwp/p.inverterKw>1.4)warnings.push('Relação CC/CA acima de 1,40: valide clipping e limites elétricos do inversor.');
 if(kwp>75)warnings.push('Potência acima de 75 kWp: esta simulação simplificada do Grupo B exige análise técnica e regulatória específica.');
 if(annualGeneration/12<target*0.95)warnings.push('O sistema selecionado gera menos que a meta mensal com a reserva solicitada.');
 if(p.billFileName&&!p.billReviewed)warnings.push('A leitura da fatura ainda precisa de conferência antes da proposta final.');
 if(p.billAnalysis?.special)warnings.push('Tarifa Social: projeção preliminar pela tarifa média líquida da fatura. Faixas, benefícios e custo de disponibilidade especial precisam de validação; não são recalculados automaticamente.');
 if(p.projectMode==='expansion')warnings.push('Proposta de ampliação: dimensionamento sobre o consumo remanescente observado. A fatura não revela toda a geração ou o autoconsumo do sistema atual; valide no inversor e na vistoria.');
 if(actualMargin<p.margin-0.1)warnings.push('O desconto reduziu a margem efetiva em relação à margem alvo.');
 return {modules,suggested,baseModules,extraModules:Math.max(0,modules-baseModules),avgConsumption,target,kwp,area:technicalArea.moduleArea,technicalArea,technicalCosts,projectedConsumption,projectedAverage,scenario,generation,annualGeneration,monthlyGeneration:annualGeneration/12,physicalMonthlyGeneration,consumption,estimatedLoad,equipment,labor,structure,extras,cost,listPrice,price,profit,actualMargin,commissionAmount:commission.commissionAmount,commissionBase:commission.commissionBase,saleTaxes:commission.saleTaxes,profitBeforeCommission:commission.profitBeforeCommission,bills,energyYears,before,after,yearlySavings,monthlySavings:yearlySavings/12,savingsPct:before?((before-after)/before*100):0,annual,payback,npv,roi:price?accumulated/price*100:0,net25:accumulated,installment,totalFinanced,principal,down,financeBalance:Math.round((Math.round(before*100)/100-Math.round(after*100)/100-Math.round(price*p.maintenance/100/12*100)/100-installment+Number.EPSILON)*100)/100,warnings};
}
export function reserveScenario(p:SolarInput,percent:number):SolarInput{
 const proposed={...p,autoTarget:true,reservePct:percent,manualModules:0,costsConfirmed:false};
 const old=calculate(p),next=calculate(proposed);
 if(p.pricing==='kit')proposed.kitCost=p.kitCost*next.modules/old.modules;
 proposed.inverterKw=next.kwp/p.inverterKw>1.4?Math.ceil(next.kwp/1.25*2)/2:p.inverterKw;
 if(proposed.inverterKw>p.inverterKw&&p.pricing==='components')proposed.inverterCost=p.inverterCost*proposed.inverterKw/p.inverterKw;
 return proposed;
}
export const money=(v:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:2}).format(v);
export const num=(v:number,d=0)=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:d}).format(v);
export const paybackLabel=(v:number|null)=>v===null?'Sem retorno em 25 anos':`${Math.floor(v)} ${Math.floor(v)===1?'ano':'anos'} e ${Math.floor(v*12)%12} ${Math.floor(v*12)%12===1?'mês':'meses'}`;
