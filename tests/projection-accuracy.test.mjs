import test from 'node:test';
import assert from 'node:assert/strict';
import {parseBill} from '../lib/bill.ts';
import {reproduceInvoice,sameBillCustomer,observedProjectionCharges} from '../lib/bill-reconciliation.ts';
import {DEFAULT_INPUT,monthlyBill,simulateEnergyYears,calculate} from '../lib/solar.ts';
import {financialComparison} from '../lib/financial-comparison.ts';
import {projectExpenses,roundMoney} from '../lib/fiscal.ts';
import {solarHistoryByPosition} from '../lib/pdf-bill-layout.ts';
import {buildProjectFromBill} from '../lib/client-project.ts';
import {inputSchema} from '../lib/validation.ts';
const input=(changes={})=>({...structuredClone(DEFAULT_INPUT),...changes});
const solar=`Equatorial Pará
Titular: Cliente Fictício
Conta Contrato: 3000000000
Referência: 10/2026
Consumo Compensado (kWh)   1.000   1,000000   0,750000   0,00   0,00   1.000,00
Energia Ativa Injetada (kWh)   800   1,000000   0,750000   0,00   0,00   -800,00
Energia Inj. mUC 02/2026 mPT (kWh)   200   1,000000   0,750000   0,00   0,00   -200,00
Parc. Inj. s/ Desc. - GD2 (kWh)   1.000   0,300000   0,237000   0,00   0,00   300,00
Benefício Tarifário Bruto SCEE   0,00   100,00   600,00
Benefício Tarifário Líquido SCEE   -500,00
Adicional Bandeira   0,00   0,00   2,00
Cip-Ilum Pub Pref Munic   50,00
Saldo Acumulado Geral Total: 400,50
Total a pagar R$ 452,00`;
test('crédito de ciclo anterior e ajuste SCEE conciliam a fatura sem aplicar Fio B duas vezes',()=>{
 const b=parseBill(solar),r=reproduceInvoice(b);assert.equal(b.solar.injectionCredit,-1000);assert.equal(b.solar.currentBalance,400.5);assert.equal(b.reconciliationDifference,0);assert.equal(r.energy,0);assert.equal(r.fioB,300);assert.equal(r.scee,100);assert.equal(r.total,452);assert.equal(r.items,452);assert.equal(r.compensationTaxPerKwh,.1);assert.equal(r.gridRate,.3);assert.equal(sameBillCustomer(b,{...b,consumerUnit:'nova-unidade'}),true);assert.equal(sameBillCustomer(b,{...b,accountCode:'outro-contrato'}),false);
});
test('leitura incompleta ou tarifa social não autoriza calibrar automaticamente o encargo SCEE',()=>{
 assert.equal(reproduceInvoice(parseBill(solar.replace('452,00','453,00'))).compensationTaxPerKwh,null);
 assert.equal(reproduceInvoice({...parseBill(solar),special:true}).compensationTaxPerKwh,null);
});
test('encargo adicional por kWh altera conta, caixa, parcelas+resíduo e fiscal uma só vez',()=>{
 const p=input({selfUse:0,phase:30,tariff:1,fioB:.3,lighting:50}),plain=monthlyBill(1000,1000,p,2026),priced=monthlyBill(1000,1000,{...p,compensationTax:{perKwh:.1,source:'Exemplo',reference:'10/2026',confirmed:true}},2026);
 // Sem encargo informado, vale a derivação da fatura real GD2 (KB 21):
 // (tarifa − 2×parcela Fio B) × 0,21207 por kWh compensado.
 assert.equal(priced.credit,1000);assert.equal(priced.compensationTax,100);
 assert.ok(Math.abs(plain.compensationTax-1000*(1-2*.3*.6)*.21207)<1e-9);
 assert.ok(Math.abs(priced.after-plain.after-(100-plain.compensationTax))<1e-9);
 const q={...p,compensationTax:{perKwh:.1,source:'Exemplo',reference:'10/2026',confirmed:true}},x=financialComparison(q),f=projectExpenses(q);assert.equal(f.total,roundMoney(calculate(q).after));assert.equal(roundMoney(f.charges.reduce((s,c)=>s+c.gross,0)),f.total);assert.equal(roundMoney(f.net+f.knownTaxes+f.lighting+f.adjustment),f.total);assert.equal(roundMoney(x.after+x.maintenance+x.installment),x.financedTotal);
});
test('ausência de encargo SCEE não equivale a zero confirmado, mesmo com Fio B informado',()=>{
 const bill=parseBill('Titular: Cliente Fictício\nConsumo: 1000 kWh\nTarifa efetiva: 1,00000\nTotal a pagar R$ 1.050,00'),p=input({billAnalysis:bill,billFileName:'exemplo.pdf',fioB:.3,tariffConfirmed:true});
 assert.equal(financialComparison(p).unknownFio,false);assert.equal(financialComparison(p).partial,true);
 assert.equal(financialComparison({...p,selfUseBasis:{kind:'assumption',percent:p.selfUse,source:'Simultaneidade conferida no exemplo',reference:'Hipótese',confirmed:true},compensationTax:{perKwh:0,source:'Isenção conferida no exemplo',reference:'Manual',confirmed:true}}).partial,false);
 assert.equal(inputSchema.safeParse({...p,compensationTax:{perKwh:-1,source:'',reference:'',confirmed:false}}).success,false);
});
test('comparação financeira usa quantidade tarifada; dimensionamento mantém consumo medido',()=>{
 const bill=parseBill('Titular: Cliente Fictício\nConsumo (kWh)   980   1,000000   0,800000   0,00   0,00   980,00\nCip-Ilum Pub Pref Munic   50,00\nTotal a pagar R$ 1.030,00\n123456 Consumo ATIVO TOTAL 1.000 2.000 1,00 1.000 kWh');
 const p=input({billAnalysis:bill,billFileName:'exemplo.pdf',tariff:1,lighting:50,cip:null,otherFixed:0});assert.equal(bill.consumption,1000);assert.equal(financialComparison(p).consumption,980);assert.equal(financialComparison(p).decompositionDifference,0);
 const next=buildProjectFromBill(bill,'','exemplo.pdf',{phone:'',email:'',city:'',useHistory:false,reservePct:20,criticalMonth:false,labor:100,margin:25,year:2026});assert.equal(next.selfUse,0);
});
test('créditos passam aos meses seguintes e não são antecipados de meses futuros',()=>{
 const p=input({selfUse:0,regime:'legacy',phase:30,tariff:1,fioB:0,inflation:0,degradation:0});
 const c=Array(12).fill(100),g=Array(12).fill(100);g[0]=300;g[1]=0;
 const bills=simulateEnergyYears(c,g,p,1)[0];assert.equal(bills[0].credit,100);assert.equal(bills[0].closingCredits,200);assert.equal(bills[1].openingCredits,200);assert.equal(bills[1].credit,100);assert.equal(bills[1].energy,0);assert.equal(bills[1].floorComplement,30);
 const reverse=simulateEnergyYears(c,[0,300,...g.slice(2)],p,1)[0];assert.equal(reverse[0].credit,0);assert.equal(reverse[0].energy,100);
});
test('créditos expiram em 60 ciclos e o saldo inicial de uma projeção nova é zero',()=>{
 const p=input({selfUse:0,inflation:0,degradation:0}),c=Array(12).fill(0),g=Array(12).fill(100),years=simulateEnergyYears(c,g,p,6);
 assert.equal(years[0][0].openingCredits,0);assert.equal(years[4][11].closingCredits,6000);assert.equal(years[5][0].expiredCredits,100);assert.equal(years[5][0].closingCredits,6000);
});
test('virada do ano aplica percentual do Fio B em cada mês e todos os demonstrativos conciliam',()=>{
 const p=input({startYear:2026,startMonth:11,selfUse:0,phase:30,fioB:.3,tariff:1,compensationTax:{perKwh:0,source:'Exemplo',reference:'Manual',confirmed:true}}),years=simulateEnergyYears(Array(12).fill(1000),Array(12).fill(1000),p,1);
 assert.equal(years[0][0].month,11);assert.equal(years[0][0].calendarYear,2026);assert.equal(years[0][1].month,0);assert.equal(years[0][1].calendarYear,2027);assert.ok(Math.abs(years[0][0].grid-180)<1e-8);assert.equal(years[0][1].grid,225);
 const x=financialComparison(p);assert.equal(x.monthly[0].calendarYear,2026);assert.equal(x.monthly[1].calendarYear,2027);for(let m=0;m<12;m++){const f=projectExpenses(p,m);assert.equal(f.total,x.monthly.find(r=>r.month===m).after);}assert.equal(projectExpenses(p).total,x.after);
});
test('geometria recupera pares do histórico mesmo com desvio vertical dos rótulos',()=>{
 const labels=['JAN/26','FEV/26','MAR/26','ABR/26','MAI/26','JUN/26'],items=[{str:'Injetado',transform:[0,0,0,0,300,0]}];
 labels.forEach((s,i)=>{items.push({str:s,transform:[0,0,0,0,200,100-i*10]},{str:String(100+i),transform:[0,0,0,0,300,103-i*9.7]},{str:String(200+i),transform:[0,0,0,0,300,99-i*9.7]});});
 const text=solarHistoryByPosition(items);assert.ok(text.includes('JAN/26   100   200'));assert.ok(text.includes('JUN/26   105   205'));assert.equal(solarHistoryByPosition(items.slice(0,-1)),'');
 const b=parseBill(solar+'\n'+text);assert.equal(b.solar.history.length,6);assert.equal(b.solar.history[0].gridKwh,100);assert.equal(b.solar.history[0].injectedKwh,200);
});
test('referência contratual fixa equipamentos, geração informada e preço sem declarar produção medida',()=>{
 const r={modules:20,moduleW:550,inverterKw:8,monthlyKwh:1300,investment:25000,source:'Contrato de exemplo',paymentTerms:'Entrada e parcelas conforme contrato'},p=input({referenceMode:true,systemReference:r,manualModules:5,moduleW:400});
 const c=calculate(p),x=financialComparison(p);assert.equal(c.modules,20);assert.equal(c.kwp,11);assert.ok(Math.abs(c.monthlyGeneration-1300)<1e-8);assert.equal(c.price,25000);assert.equal(x.price,25000);assert.ok(c.warnings.some(w=>w.includes('não medida')));assert.equal(inputSchema.safeParse(p).success,true);assert.equal(inputSchema.safeParse({...p,systemReference:null}).success,false);
});
test('custos de compensação acima da economia são mostrados como perda, sem esconder caixa negativo',()=>{
 const p=input({selfUse:0,tariff:1,fioB:.5,compensationTax:{perKwh:1,source:'Teste de limite',reference:'Manual',confirmed:true}}),b=monthlyBill(1000,1000,p,2026);assert.ok(b.after>b.before);assert.ok(b.savings<0);
});

test('despesas observadas GD2 projetam o total da fatura mais o custo de disponibilidade',()=>{
 // A fatura sintética não itemiza disponibilidade; nas faturas reais GD2 o
 // mínimo da ligação soma com a parcela Fio B (KB 21, Cliente B 10/2026):
 // 452 da fatura + 30 do piso monofásico = 482 na projeção.
 const b=parseBill(solar),p=input({billAnalysis:b,projectMode:'new',selfUse:0,tariff:1,lighting:0,otherFixed:0}),next=observedProjectionCharges(p,b);assert.equal(b.solar.gridRegime,'GD2');assert.equal(next.fioB,.5);assert.equal(next.lighting,50);assert.equal(next.otherFixed,2);assert.equal(next.compensationTax.perKwh,.1);assert.equal(roundMoney(monthlyBill(1000,1000,next,2026).after),452);assert.equal(p.fioB,.482465);assert.equal(next.cip.mode,'manual');assert.equal(next.cip.billCip,50);assert.equal(next.compensationTax.confirmed,false);assert.throws(()=>observedProjectionCharges({...p,projectMode:'expansion'},b));assert.throws(()=>observedProjectionCharges(p,{...b,solar:{...b.solar,gridRegime:'GD3'}}));
});

test('encargo SCEE fracionário é arredondado apenas após a composição do cenário futuro',()=>{
 const p=input({consumption:398,consumptionScenario:'project',autoTarget:false,target:600,selfUse:17.3,compensationTax:{perKwh:.137939,source:'Hipótese de teste',reference:'10/2026',confirmed:true}});
 const f=projectExpenses(p),x=financialComparison(p);
 assert.equal(roundMoney(f.charges.reduce((s,c)=>s+c.gross,0)),f.total);
 assert.equal(f.total,x.after);
 assert.equal(roundMoney(x.after+x.installment+x.maintenance),x.financedTotal);
});

// --- Calibração da base de crédito pela fatura GD2 (§8.3, análise Fio B 13/12/2026) ---
// Fatura GD2 sintética com os números da análise (Cliente B, 10/2026):
// compensado 999,28 kWh; Fio B R$ 288,68; SCEE R$ 137,84; CIP R$ 142,52;
// bandeira R$ 0,21; total R$ 569,25. Conta-contrato e cliente fictícios.
const gd2Bill=(over={})=>({
 sourceFileName:'',hasSolar:true,client:'Cliente Fictício',document:'',consumerUnit:'UC-FICTICIA',accountCode:'3000000000',
 reference:'10/2026',dueDate:'',consumption:1015,total:569.25,lighting:142.52,tariff:1.326789,fioB:0.288888,distributor:'Equatorial Pará',address:'',notes:[],
 phase:50,group:'B1',classification:'',special:false,unitTariff:0,tariffWithoutTaxes:0,measuredKwh:1015,quantityKwh:1015,freeKwh:0,
 solar:{gridRegime:'GD2',gridConsumption:1015,injected:944,compensated:999.28,billedConsumption:1015,compensationDebit:935.02,injectionCredit:-935.02,currentBalance:492.29,expiredCredits:null,history:[],meterReadings:[]},
 items:[
  {label:'Consumo Compensado (kWh)',amount:935.02,category:'compensation',recurring:true},
  {label:'Energia Ativa Injetada (kWh)',amount:-883.30,category:'injection',recurring:true},
  {label:'Energia Inj. mUC (kWh)',amount:-51.72,category:'injection',recurring:true},
  {label:'Uso da rede / Fio B · lançamento explícito',amount:288.68,category:'other',recurring:true},
  {label:'Benefício Tarifário Bruto SCEE',amount:649.80,category:'benefit',recurring:true},
  {label:'Benefício Tarifário Líquido SCEE',amount:-511.96,category:'benefit',recurring:true},
  {label:'Adicional Bandeira',amount:0.21,category:'flag',recurring:true},
  {label:'Cip-Ilum Pub Pref Munic',amount:142.52,category:'fixed',recurring:true},
 ],
 taxes:[],history:[],recurringTotal:569.25,nonRecurring:0,netEnergy:0,effectiveAverage:0,reconciledTotal:569.25,reconciliationDifference:0,
 readingDays:30,previousReading:'',currentReading:'',...over});

test('despesas observadas GD2 calibram a base de crédito pelo compensado da fatura',()=>{
 const b=gd2Bill(),p=input({billAnalysis:b,billAnalyses:[b],projectMode:'new',selfUse:35,tariff:1.326789,lighting:0,otherFixed:0});
 const r=reproduceInvoice(b);assert.equal(r.difference,0);assert.equal(r.complete,true);
 const next=observedProjectionCharges(p,b);
 assert.equal(next.calibratedCredit.kwh,999.28);assert.equal(next.calibratedCredit.months,1);assert.equal(next.calibratedCredit.confirmed,false);
 assert.equal(next.fioB.toFixed(5),'0.48148');assert.equal(next.compensationTax.perKwh.toFixed(5),'0.13794');
 // Sem a calibração, o mesmo projeto usa o crédito modelado (teto ~54,5%).
 const modeled=monthlyBill(1015,1200,p,2026);
 assert.ok(modeled.credit<700);
 // Com a calibração, o mês de referência reproduz a fatura real ao centavo.
 const calibrated=monthlyBill(1015,1200,next,2026);
 assert.equal(calibrated.credit,999.28);assert.equal(roundMoney(calibrated.grid),288.68);assert.equal(roundMoney(calibrated.compensationTax),137.84);
 assert.equal(roundMoney(calibrated.after),569.25);
 assert.equal(inputSchema.safeParse(next).success,true);
});

test('base calibrada é a média de 12 meses do compensado observado; sem fatura GD2 vale o modelo',()=>{
 // Fatura mais antiga com total divergente dos itens (R$ 600 vs R$ 569,25):
 // não reconcilia e fica fora da média.
 const older=gd2Bill({reference:'09/2026',total:600,solar:{gridRegime:'GD2',gridConsumption:900,injected:850,compensated:800.72,billedConsumption:900,compensationDebit:0,injectionCredit:0,currentBalance:null,expiredCredits:null,history:[],meterReadings:[]}});
 const b=gd2Bill(),p=input({billAnalysis:b,billAnalyses:[older,b],projectMode:'new',selfUse:35,tariff:1.326789,lighting:0,otherFixed:0});
 assert.equal(reproduceInvoice(older).complete,false);
 const next=observedProjectionCharges(p,b);
 assert.equal(next.calibratedCredit.kwh,999.28);assert.equal(next.calibratedCredit.months,1);
 // Duas faturas GD2 reconciliadas: a base é a média do compensado observado.
 const olderOk=gd2Bill({reference:'09/2026',consumption:900,total:438.34,solar:{gridRegime:'GD2',gridConsumption:900,injected:850,compensated:800.72,billedConsumption:900,compensationDebit:749.23,injectionCredit:-795.34,currentBalance:null,expiredCredits:null,history:[],meterReadings:[]},
  items:[
   {label:'Consumo Compensado (kWh)',amount:749.23,category:'compensation',recurring:true},
   {label:'Energia Ativa Injetada (kWh)',amount:-795.34,category:'injection',recurring:true},
   {label:'Uso da rede / Fio B · lançamento explícito',amount:231.32,category:'other',recurring:true},
   {label:'Benefício Tarifário Bruto SCEE',amount:520.63,category:'benefit',recurring:true},
   {label:'Benefício Tarifário Líquido SCEE',amount:-410.23,category:'benefit',recurring:true},
   {label:'Adicional Bandeira',amount:0.21,category:'flag',recurring:true},
   {label:'Cip-Ilum Pub Pref Munic',amount:142.52,category:'fixed',recurring:true},
  ]});
 assert.equal(reproduceInvoice(olderOk).complete,true);
 const avg=observedProjectionCharges({...p,billAnalyses:[olderOk,b]},b);
 assert.equal(avg.calibratedCredit.kwh,900);assert.equal(avg.calibratedCredit.months,2);
 // Fatura de outro cliente não entra na média nem autoriza a calibração.
 assert.throws(()=>observedProjectionCharges(p,{...b,accountCode:'outro-contrato'}));
 // Sem fatura GD2 aplicada, monthlyBill não usa base calibrada.
 const plain=input({consumption:1000,selfUse:35});
 assert.equal(plain.calibratedCredit,null);
 assert.ok(monthlyBill(1000,1200,plain,2026).credit<1000);
});

test('estimativa de consumo a partir do valor desconta a CIP da faixa (§8.4)',async()=>{
 const {draftProposalFromLead}=await import('../lib/lead-intake.ts');
 const lead={name:'Cliente Fictício',city:'Ananindeua • PA',billValue:1600,source:'simulador',contact:'',phone:'',email:'',externalId:'teste-1600'};
 const draft=draftProposalFromLead(lead,'2026-12-13T12:00:00.000Z');
 // Ananindeua residencial acima de 1.000 kWh: CIP R$ 178,21; (1.600 − 178,21) ÷ 1,326789 = 1.072 kWh (era 1.206 sem o desconto).
 assert.equal(draft.consumption,1072);
 assert.equal(draft.lighting,178.21);
 assert.equal(draft.leadIntake.estimatedConsumption,true);
 assert.ok(draft.leadIntake.pendingFields.includes('fatura'));
});
