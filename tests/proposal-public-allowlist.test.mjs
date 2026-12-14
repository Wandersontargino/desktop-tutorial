import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {DEFAULT_INPUT,calculate,loadConsumption} from '../lib/solar.ts';
import {parseBill} from '../lib/bill.ts';
import {buildProjectFromBill,costComparison,profileFromProject} from '../lib/client-project.ts';
import {createClientAndProject} from '../lib/bill-import-server.ts';
import {purgeReviewedBillText,billTextPurgeable,purgeStoredBillText} from '../lib/bill-retention.ts';
import {financialComparison} from '../lib/financial-comparison.ts';
import {financialReference} from '../lib/financial-reference.ts';
import {publicProposalData,PUBLIC_PROPOSAL_FIELDS,BLOCKED_PROPOSAL_DEFAULTS,PUBLIC_BILL_FIELDS,BLOCKED_BILL_DEFAULTS,DEFAULT_SHARE_EXPIRY_DAYS,shareTokenHash} from '../lib/proposal-share.ts';
import {createShare,setShareEnabled,resolveShare,getShare} from '../lib/proposal-share-server.ts';

function database(){
 const sql=new DatabaseSync(':memory:');
 sql.exec(`CREATE TABLE solar_records(id TEXT PRIMARY KEY,owner_id TEXT,kind TEXT,payload TEXT,revision INTEGER,created_at TEXT,updated_at TEXT);
 CREATE TABLE proposal_shares(id TEXT PRIMARY KEY,owner_id TEXT,proposal_id TEXT,token_hash TEXT,enabled INTEGER,expires_at TEXT,view_count INTEGER,last_viewed_at TEXT,created_at TEXT,updated_at TEXT,issued_at TEXT);
 CREATE UNIQUE INDEX proposal_shares_token_hash ON proposal_shares(token_hash);
 CREATE UNIQUE INDEX proposal_shares_owner_proposal ON proposal_shares(owner_id,proposal_id);
 CREATE TABLE proposal_views(id TEXT PRIMARY KEY,share_id TEXT,proposal_id TEXT,viewed_at TEXT);`);
 class Statement{constructor(query){this.query=query;this.values=[];}bind(...values){this.values=values;return this;}async first(){return sql.prepare(this.query).get(...this.values)||null;}async all(){return {results:sql.prepare(this.query).all(...this.values)};}run(){return {meta:sql.prepare(this.query).run(...this.values)};}}
 return {sql,prepare:q=>new Statement(q),batch:async statements=>{sql.exec('BEGIN');try{const results=statements.map(s=>s.run());sql.exec('COMMIT');return results;}catch(e){sql.exec('ROLLBACK');throw e;}}};
}
// Fatura sintética completa: todos os campos de BillReading com valores sentinela.
const kitchenSinkBill={
 sourceFileName:'conta-maria-11-2026.pdf',hasSolar:true,
 solar:{gridRegime:'GD2',gridConsumption:2000,injected:1300,compensated:1300,billedConsumption:700,compensationDebit:50,injectionCredit:120,currentBalance:999,expiredCredits:42,history:[{period:'2026-10',gridKwh:1800,injectedKwh:1400}],meterReadings:[{type:'grid',previous:10000,current:12000,factor:1,kwh:2000}]},
 client:'Maria Teste',document:'123.456.789-00',consumerUnit:'9.999.888.777-66',accountCode:'CONTACONTRATO-123',reference:'11/2026',dueDate:'01/12/2026',
 consumption:409,total:450,lighting:35,tariff:1.32,fioB:0.48,distributor:'Equatorial Pará',address:'Rua Fictícia, 123',notes:['nota do leitor SECRETA'],
 phase:50,group:'B1',classification:'Residencial baixa renda',special:true,unitTariff:1.1,tariffWithoutTaxes:0.9,
 measuredKwh:409,quantityKwh:420,freeKwh:0,
 items:[{label:'Parcelamento de débitos',amount:50,category:'other',recurring:true}],taxes:[{name:'ICMS',base:100,rate:18,amount:18}],
 history:[{period:'2026-01',kwh:380},{period:'2026-02',kwh:392},{period:'2026-11',kwh:409}],
 recurringTotal:450,nonRecurring:0,netEnergy:409,effectiveAverage:1.1,reconciledTotal:450,reconciliationDifference:0,readingDays:30,previousReading:'10000',currentReading:'10409',
};
const kitchenSinkInput=()=>({...structuredClone(DEFAULT_INPUT),
 client:'Maria Teste',city:'Ananindeua • PA',document:'123.456.789-00',phone:'(91) 90000-0000',email:'maria@example.com',address:'Rua Fictícia, 123',clientId:'client_1',consumerUnit:'9.999.888.777-66',
 billReference:'11/2026',billTotal:450,billConsumption:409,billText:'TEXTO INTEGRAL DA FATURA '.repeat(50),billFileName:'conta-maria-11-2026.pdf',billReviewed:true,
 billAnalysis:structuredClone(kitchenSinkBill),billAnalyses:[structuredClone(kitchenSinkBill)],
 solarComparison:{bill:structuredClone(kitchenSinkBill),fileName:'conta-solar.pdf'},
 loads:[{id:'l1',name:'Ar-condicionado 12000 BTU',quantity:2,watts:1500,hours:8,days:30,duty:80},{id:'l2',name:'Geladeira duplex',quantity:1,watts:150,hours:24,days:30,duty:50}],
 useLoadConsumption:true,tariffSource:'FONTE INTERNA KB99 - NÃO EXIBIR',tariff:1.32,fioB:0.48,tariffConfirmed:true,costsConfirmed:true,
 notes:'anotação interna SECRETA do dono',supplier:'Fornecedor Interno',margin:25,commission:5,moduleCost:999,
 systemReference:{modules:10,moduleW:610,inverterKw:5,monthlyKwh:500,investment:20000,source:'FONTE INTERNA',paymentTerms:'condição interna'},
 billingAdjustment:{factor:1.02,reference:'REF-INTERNA',source:'FONTE INTERNA',confirmed:true},
 compensationTax:{perKwh:0.1,source:'FONTE INTERNA',reference:'REF-INTERNA',confirmed:true},
 // Base de crédito calibrada (§8.3): o número atravessa para a página pública
 // (sem ele os cálculos divergiriam); a fonte fica fora, como nos ajustes.
 calibratedCredit:{kwh:1300,months:1,source:'FONTE INTERNA',reference:'REF-INTERNA',confirmed:false},
 selfUseBasis:{kind:'assumption',percent:35,source:'FONTE INTERNA',reference:'REF-INTERNA',confirmed:true},
 proposalDetails:{moduleBrand:'Marca X',inverterBrand:'Inversor Y',moduleWarranty:'25 anos',inverterWarranty:'10 anos',installationWarranty:'5 anos',performanceWarranty:'25 anos',delivery:'30 dias',exclusions:'Obras civis',support:'Suporte 5 anos',paymentTerms:'condição de pagamento INTERNA'},
 leadIntake:{source:'simulador',externalId:'x',billValue:450,receivedAt:'2026-12-06T00:00:00.000Z',estimatedConsumption:false,pendingFields:[]},
 crmStage:'negociacao',status:'Enviada',kitDescription:'descrição interna do kit',tariffName:'Equatorial Pará',
 technicalFees:[{id:'art',name:'ART',amount:285,source:'FONTE',confirmed:true}],
 materials:[{id:'cable_dc',description:'Cabo solar CC',specification:'6mm2',quantity:50,unit:'m',unitCost:12,includedInBase:false}],
 extras:[{id:'e1',name:'Serviço extra',quantity:1,unit:400}],
});

test('achado 12: toda chave de SolarInput está classificada (pública ou bloqueada)',()=>{
 const pub=new Set(PUBLIC_PROPOSAL_FIELDS),blocked=new Set(Object.keys(BLOCKED_PROPOSAL_DEFAULTS));
 for(const key of Object.keys(DEFAULT_INPUT)){
  assert.ok(pub.has(key)||blocked.has(key),`chave sem decisão explícita: ${key}`);
  assert.ok(!(pub.has(key)&&blocked.has(key)),`chave nas duas listas: ${key}`);
 }
 // Chaves opcionais do tipo, fora do DEFAULT_INPUT, também classificadas.
 for(const key of ['systemType','inverterReadings','selfUseBasis','billingAdjustment','sizingBasis','technicalFees','materials','consumptionScenario','futureConsumption','technicalArea','proposalDetails','analysisView','generationSuggestion','commissionBasis','minimumProfit','minimumNetMargin','crmStage','calibratedCredit']){
  assert.ok(pub.has(key)||blocked.has(key),`chave opcional sem decisão explícita: ${key}`);
 }
});
test('achado 12: toda chave de BillReading está classificada (pública ou bloqueada)',()=>{
 const pub=new Set(PUBLIC_BILL_FIELDS),blocked=new Set(Object.keys(BLOCKED_BILL_DEFAULTS));
 for(const key of Object.keys(kitchenSinkBill)){
  assert.ok(pub.has(key)||blocked.has(key),`chave da fatura sem decisão explícita: ${key}`);
  assert.ok(!(pub.has(key)&&blocked.has(key)),`chave da fatura nas duas listas: ${key}`);
 }
});
test('achado 12: objeto público não serializa nada além da lista de permissão',()=>{
 const input=kitchenSinkInput(),pub=publicProposalData(input),dump=JSON.stringify(pub);
 for(const secret of ['123.456.789-00','(91) 90000-0000','maria@example.com','Rua Fictícia','9.999.888.777-66','CONTACONTRATO-123','TEXTO INTEGRAL','anotação interna SECRETA','FONTE INTERNA','REF-INTERNA','FONTE INTERNA KB99','Ar-condicionado 12000 BTU','Geladeira duplex','Residencial baixa renda','nota do leitor SECRETA','Fornecedor Interno','condição de pagamento INTERNA','conta-maria-11-2026.pdf','conta-solar.pdf']){
  assert.ok(!dump.includes(secret),`vazamento no objeto público: ${secret}`);
 }
 assert.equal(pub.client,'Maria Teste');assert.equal(pub.city,'Ananindeua • PA');
 assert.equal(pub.document,'');assert.equal(pub.phone,'');assert.equal(pub.email,'');assert.equal(pub.address,'');assert.equal(pub.clientId,'');assert.equal(pub.consumerUnit,'');
 assert.equal(pub.billText,'');assert.equal(pub.billFileName,'');assert.equal(pub.billReference,'');assert.equal(pub.billTotal,0);assert.equal(pub.billConsumption,0);
 assert.equal(pub.margin,0);assert.equal(pub.commission,0);assert.equal(pub.moduleCost,0);assert.equal(pub.supplier,'');assert.equal(pub.tariffSource,'');
 assert.equal(pub.leadIntake,null);assert.equal(pub.crmStage,undefined);assert.equal(pub.solarComparison,null);assert.deepEqual(pub.billAnalyses,[]);
 assert.equal(pub.notes,'Valores sujeitos à vistoria e à confirmação das condições de instalação.');
 assert.equal(pub.proposalDetails.paymentTerms,'');assert.equal(pub.proposalDetails.moduleBrand,'Marca X');
 assert.equal(pub.systemReference.source,'');assert.equal(pub.systemReference.paymentTerms,'');assert.equal(pub.systemReference.investment,20000);
 assert.equal(pub.billingAdjustment.reference,'');assert.equal(pub.billingAdjustment.factor,1.02);
 assert.equal(pub.compensationTax.source,'');assert.equal(pub.compensationTax.perKwh,0.1);
 assert.equal(pub.calibratedCredit.kwh,1300);assert.equal(pub.calibratedCredit.months,1);
 assert.equal(pub.calibratedCredit.source,'');assert.equal(pub.calibratedCredit.reference,'');assert.equal(pub.calibratedCredit.confirmed,false);
 assert.equal(pub.selfUseBasis,null);assert.equal(pub.technicalFees,null);assert.equal(pub.technicalArea,null);
 assert.equal(pub.extras[0].unit,0);assert.equal(pub.materials[0].unitCost,null);assert.equal(pub.materials[0].includedInBase,true);
 // Cargas: nomes apagados, matemática preservada.
 assert.deepEqual(pub.loads.map(l=>l.name),['','']);assert.equal(loadConsumption(pub.loads),loadConsumption(input.loads));
 // Fatura mínima: só números de conta; sem flag social, histórico, vencimento, saldos.
 const b=pub.billAnalysis;
 assert.equal(b.total,450);assert.equal(b.consumption,409);assert.equal(b.recurringTotal,450);assert.equal(b.quantityKwh,409); // fatura de Tarifa Social: quantidade = consumo (ver teste dedicado)
 assert.equal(b.special,false);assert.equal(b.classification,'');assert.equal(b.reference,'11/2026');assert.equal(b.dueDate,'');assert.equal(b.document,'');assert.equal(b.consumerUnit,'');assert.equal(b.address,'');
 assert.equal(b.lighting,35); // CIP total atravessa: o documento exibe a CIP da conta com solar
 assert.deepEqual(b.history,[]);assert.deepEqual(b.items,[]);assert.deepEqual(b.taxes,[]);assert.deepEqual(b.notes,[]);
 assert.equal(b.hasSolar,true);assert.equal(b.solar.billedConsumption,700);assert.equal(b.solar.compensated,1300);assert.equal(b.solar.currentBalance,null);assert.equal(b.solar.injected,0);assert.deepEqual(b.solar.history,[]);assert.deepEqual(b.solar.meterReadings,[]);
 // Comparação antes/depois: resumo pré-calculado das faturas completas. A
 // fixture usa a mesma fatura com solar nos dois lados: não há "antes", e a
 // fatura não concilia (itens somam R$ 50 de R$ 450) — sem diferença validada.
 assert.deepEqual(pub.billComparison,{before:null,after:{reference:'11/2026',total:450,compensatedKwh:1300,fioB:null,lighting:35},difference:null,complete:false});
 // Nenhuma chave fora das listas aparece no objeto.
 const allowed=new Set([...PUBLIC_PROPOSAL_FIELDS,...Object.keys(BLOCKED_PROPOSAL_DEFAULTS)]);
 for(const key of Object.keys(pub))assert.ok(allowed.has(key),`chave fora das listas no objeto público: ${key}`);
});
test('achado 12: números da página pública e do PDF são idênticos aos internos',()=>{
 const input=kitchenSinkInput();
 const a=calculate(input),b=calculate(publicProposalData(input));
 for(const key of ['price','installment','after','before','monthlySavings','monthlyGeneration','avgConsumption','kwp','modules'])assert.ok(Math.abs(a[key]-b[key])<1e-8,`${key}: interno ${a[key]} ≠ público ${b[key]}`);
 const fa=financialComparison(input),fb=financialComparison(publicProposalData(input));
 assert.equal(fb.current,fa.current);assert.equal(fb.historicalCurrent,fa.historicalCurrent);assert.equal(fb.cashTotal,fa.cashTotal);assert.equal(fb.financedTotal,fa.financedTotal);
 assert.deepEqual(fb.monthly.map(m=>({before:m.before,after:m.after,cash:m.cash,financed:m.financed})),fa.monthly.map(m=>({before:m.before,after:m.after,cash:m.cash,financed:m.financed})));
 const ra=financialReference(input),rb=financialReference(publicProposalData(input));
 assert.equal(rb.amount,ra.amount);assert.equal(rb.kwh,ra.kwh);assert.equal(rb.label,ra.label); // 'Última fatura · 11/2026': o período atravessa para o documento
});
test('achado 12: fatura de Tarifa Social sem solar não vaza a flag e mantém o número exato',()=>{
 const input=kitchenSinkInput();
 // Sem solar: o consumo da fatura vem da quantidade tarifada quando não há
 // flag — com a flag bloqueada, a fatura pública usa o consumo para não divergir.
 input.billAnalysis={...structuredClone(kitchenSinkBill),hasSolar:false,solar:undefined};
 input.billAnalyses=[];
 const pub=publicProposalData(input);
 assert.equal(pub.billAnalysis.special,false);
 assert.equal(pub.billAnalysis.quantityKwh,409); // usa o consumo quando a flag é bloqueada
 assert.ok(!JSON.stringify(pub).includes('baixa renda'));
 const fa=financialComparison(input),fb=financialComparison(pub);
 assert.equal(fb.current,fa.current);
 assert.equal(fb.monthly[0].before,fa.monthly[0].before);
});
test('achado 12: modo de referência contratual preserva investimento sem vazar fonte',()=>{
 const input=kitchenSinkInput();
 input.referenceMode=true;input.systemReference={modules:12,moduleW:610,inverterKw:6,monthlyKwh:600,investment:24000,source:'FONTE INTERNA',paymentTerms:'interna'};
 const pub=publicProposalData(input);
 assert.equal(calculate(pub).price,24000);assert.equal(calculate(input).price,24000);
 assert.ok(!JSON.stringify(pub).includes('FONTE INTERNA'));
});

test('achado 13: link novo sem prazo expira em 30 dias por padrão',async()=>{
 const db=database(),now='2026-12-06T00:00:00.000Z';
 db.sql.prepare('INSERT INTO solar_records VALUES (?,?,?,?,1,?,?)').run('p1','owner-a','proposal',JSON.stringify({...DEFAULT_INPUT,client:'Cliente',status:'Enviada'}),now,now);
 const {share}=await createShare(db,'owner-a','p1',null);
 assert.equal(DEFAULT_SHARE_EXPIRY_DAYS,30);
 const ms=new Date(share.expiresAt).getTime()-Date.now();
 assert.ok(ms>29*24*60*60*1000&&ms<=30*24*60*60*1000,`expiração fora da janela de 30 dias: ${share.expiresAt}`);
 const explicit=await createShare(db,'owner-a','p1',7);
 const ms7=new Date(explicit.share.expiresAt).getTime()-Date.now();
 assert.ok(ms7>6*24*60*60*1000&&ms7<=7*24*60*60*1000);
});
test('achado 13: reativar gera token novo e invalida o antigo',async()=>{
 const db=database(),now='2026-12-06T00:00:00.000Z';
 db.sql.prepare('INSERT INTO solar_records VALUES (?,?,?,?,1,?,?)').run('p1','owner-a','proposal',JSON.stringify({...DEFAULT_INPUT,client:'Cliente',status:'Enviada'}),now,now);
 const first=await createShare(db,'owner-a','p1',null);
 assert.ok(await resolveShare(db,first.token,new Date('2026-12-06T13:00:00.000Z')));
 await setShareEnabled(db,'owner-a','p1',false);
 assert.equal(await resolveShare(db,first.token,new Date('2026-12-06T13:00:00.000Z')),null);
 const reactivated=await setShareEnabled(db,'owner-a','p1',true);
 assert.notEqual(reactivated.token,first.token);
 assert.equal(await resolveShare(db,first.token,new Date('2026-12-06T13:00:00.000Z')),null);
 const resolved=await resolveShare(db,reactivated.token,new Date('2026-12-06T13:00:00.000Z'));
 assert.ok(resolved);assert.equal(resolved.viewCount,1);
 const ms=new Date(reactivated.share.expiresAt).getTime()-Date.now();
 assert.ok(ms>29*24*60*60*1000&&ms<=30*24*60*60*1000);
 assert.equal(reactivated.share.viewCount,0); // contadores zerados na reativação
});
test('achado 13: link antigo sem expiração continua válido (decisão documentada)',async()=>{
 const db=database();
 db.sql.prepare('INSERT INTO solar_records VALUES (?,?,?,?,1,?,?)').run('p1','owner-a','proposal',JSON.stringify({...DEFAULT_INPUT,client:'Cliente',status:'Enviada'}),'2026-11-01T00:00:00.000Z','2026-11-01T00:00:00.000Z');
 const {token}=await createShare(db,'owner-a','p1',null);
 // Simula linha legada: expiração removida manualmente (estado pré-correção).
 db.sql.prepare("UPDATE proposal_shares SET expires_at=NULL,issued_at=NULL,created_at='2026-11-01T00:00:00.000Z' WHERE proposal_id=?").run('p1');
 const resolved=await resolveShare(db,token,new Date('2026-12-12T12:00:00.000Z'));
 assert.ok(resolved);assert.equal(resolved.issuedAt,'2026-11-01T00:00:00.000Z');
 assert.equal((await shareTokenHash(token)).length,64);
});

test('achado 14: emissão é imutável — aberturas não renovam a validade',async()=>{
 const db=database(),now='2026-12-06T00:00:00.000Z';
 db.sql.prepare('INSERT INTO solar_records VALUES (?,?,?,?,1,?,?)').run('p1','owner-a','proposal',JSON.stringify({...DEFAULT_INPUT,client:'Cliente',status:'Enviada'}),now,'2026-12-06T09:00:00.000Z');
 const {token,share}=await createShare(db,'owner-a','p1',null);
 assert.equal(share.issuedAt,share.createdAt);
 const first=await resolveShare(db,token,new Date('2026-12-06T13:00:00.000Z'));
 assert.equal(first.issuedAt,share.issuedAt);assert.equal(first.proposalUpdatedAt,'2026-12-06T09:00:00.000Z');
 const afterViews=await getShare(db,'owner-a','p1');
 assert.equal(afterViews.issuedAt,share.issuedAt);assert.equal(afterViews.updatedAt,share.updatedAt);
 const second=await resolveShare(db,token,new Date('2026-12-20T13:00:00.000Z'));
 assert.equal(second.issuedAt,share.issuedAt);assert.equal(second.viewCount,2);
 assert.equal((await getShare(db,'owner-a','p1')).updatedAt,share.updatedAt);
});
test('achado 14: regenerar emite nova data; revogar preserva a emissão',async()=>{
 const db=database(),now='2026-12-06T00:00:00.000Z';
 db.sql.prepare('INSERT INTO solar_records VALUES (?,?,?,?,1,?,?)').run('p1','owner-a','proposal',JSON.stringify({...DEFAULT_INPUT,client:'Cliente',status:'Enviada'}),now,now);
 const first=await createShare(db,'owner-a','p1',null);
 await setShareEnabled(db,'owner-a','p1',false);
 const afterRevoke=await getShare(db,'owner-a','p1');
 assert.equal(afterRevoke.issuedAt,first.share.issuedAt);
 const regenerated=await createShare(db,'owner-a','p1',null);
 assert.ok(new Date(regenerated.share.issuedAt).getTime()>=new Date(first.share.issuedAt).getTime());
 assert.equal(regenerated.share.viewCount,0);
});

const billText=`CLASSIFICACAO: RESIDENCIAL PLENO
CLIENTE: MARIA TESTE
CPF: 123.456.789-00
RUA DE TESTE, 1 - MUNICIPIO FICTICIO - PA
08/2026  01/09/2026  R$ 450,00
Consumo (kWh)  409  1,000000  0,800000  0,00  0,00  409,00
Cip-Ilum Pub Pref Munic  35,00`;
const billOptions={phone:'',email:'',city:'Ananindeua • PA',useHistory:false,reservePct:30,criticalMonth:false,labor:110,margin:25,year:2026,simulation:false};
const reviewedProject=()=>buildProjectFromBill(parseBill(billText),billText,'conta-maria.pdf',billOptions);

test('achado 15: expurgo pós-conferência preserva todos os valores derivados',()=>{
 const before=reviewedProject();
 assert.equal(before.billReviewed,true);assert.ok(before.billText.length>0);assert.ok(before.billAnalysis.consumption>0);
 const after=purgeReviewedBillText(before);
 assert.equal(after.billText,'');assert.ok(before.billText.length>0);
 const a=calculate(before),b=calculate(after);
 for(const key of ['price','installment','after','before','monthlySavings','monthlyGeneration','avgConsumption','kwp','modules'])assert.ok(Math.abs(a[key]-b[key])<1e-8,`${key} mudou com o expurgo`);
 assert.deepEqual(costComparison(after),costComparison(before));
 assert.deepEqual(profileFromProject(after),profileFromProject(before));
 assert.deepEqual(financialReference(after),financialReference(before));
 assert.deepEqual(publicProposalData(after),publicProposalData(before));
});
test('achado 15: sem conferência ou sem consumo extraído, o texto é preservado',()=>{
 const notReviewed={...reviewedProject(),billReviewed:false};
 assert.equal(purgeReviewedBillText(notReviewed).billText,notReviewed.billText);
 assert.equal(billTextPurgeable(notReviewed),false);
 const noConsumption={...reviewedProject(),billAnalysis:{...reviewedProject().billAnalysis,consumption:0}};
 assert.equal(purgeReviewedBillText(noConsumption).billText,noConsumption.billText);
 assert.equal(billTextPurgeable(reviewedProject()),true);
});
test('achado 15: importação grava a proposta sem o texto integral e mantém a análise',async()=>{
 const db=database(),before=reviewedProject();
 const created=await createClientAndProject(db,'owner-a',crypto.randomUUID(),before);
 assert.equal(created.proposal.data.billText,'');
 assert.ok(created.proposal.data.billAnalysis.consumption>0);
 assert.equal(created.proposal.data.billAnalysis.total,before.billAnalysis.total);
 assert.equal(created.client.data.name,'MARIA TESTE');
 assert.equal(db.sql.prepare('SELECT COUNT(*) AS n FROM solar_records').get().n,2);
 const again=await createClientAndProject(db,'owner-a',crypto.randomUUID(),before);
 assert.equal(again.replayed,false);
});
test('achado 15: expurgo pontual de proposta gravada só toca o texto',async()=>{
 const db=database(),before=reviewedProject();
 db.sql.prepare('INSERT INTO solar_records VALUES (?,?,?,?,1,?,?)').run('p1','owner-a','proposal',JSON.stringify(before),'2026-12-06T00:00:00.000Z','2026-12-06T00:00:00.000Z');
 const first=await purgeStoredBillText(db,'owner-a','p1');
 assert.equal(first.purged,true);
 const stored=JSON.parse(db.sql.prepare("SELECT payload FROM solar_records WHERE id='p1'").get().payload);
 assert.equal(stored.billText,'');assert.equal(stored.billAnalysis.total,before.billAnalysis.total);assert.equal(stored.client,'MARIA TESTE');
 assert.equal(db.sql.prepare("SELECT revision FROM solar_records WHERE id='p1'").get().revision,2);
 const second=await purgeStoredBillText(db,'owner-a','p1');
 assert.equal(second.purged,false);
 assert.equal((await purgeStoredBillText(db,'owner-a','inexistente')).purged,false);
});
