import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {DEFAULT_INPUT} from '../lib/solar.ts';
import {clientBillSummary} from '../lib/client-bill-summary.ts';
import {financialReference} from '../lib/financial-reference.ts';
import {publicProposalData} from '../lib/proposal-share.ts';
import {clientSafeProject} from '../lib/admin-privacy.ts';
import {createShare,resolveShare} from '../lib/proposal-share-server.ts';
import {generateProposalPdf} from '../lib/pdf/proposal-pdf.ts';

// Fixture com os números reais do rascunho CS-2026-8B0827D4 (Gizele Lima Torres,
// 18,3 kWp), verificados ao vivo em 14/12/2026 08:42-08:48 no dashboard/Raio-X:
// ANTES DO SOLAR 08/2025 R$ 1.813,35 · 1.262 kWh; COM SOLAR 10/2026 R$ 569,25 ·
// 999,28 kWh compensados; Fio B R$ 288,68; CIP R$ 142,52; DIFERENÇA R$ 1.244,10;
// conferência detalhada fecha em R$ 569,25 com diferença não conciliada R$ 0,00.
// Identificadores são fictícios (mesmo padrão dos demais testes): a conta
// contrato e a unidade consumidora existem só para provar o vínculo entre as
// duas faturas — e devem NUNCA aparecer no documento público.
// Detalhes da conta 10/2026 (registro da correção GD2 de 14/12): consumo
// faturado 1.015 kWh, injetada 944 kWh, saldo 492,29 kWh, componente Fio B
// 0,288888 R$/kWh. A parcela "Energia após a compensação" (R$ 138,05) é a
// diferença aritmética 569,25 − 288,68 − 142,52 usada só para fechar a
// conciliação da fixture; os números exibidos no documento são os verificados.
const bill=(over={})=>({sourceFileName:'conta-ficticia.pdf',hasSolar:false,solar:undefined,
 client:'Gizele Lima Torres',document:'000.000.000-00',consumerUnit:'1000000001',accountCode:'3000000000',
 reference:'08/2025',dueDate:'',consumption:1262,total:1813.35,lighting:0,tariff:1.4369,fioB:0,
 distributor:'Equatorial Pará',address:'Endereço fictício, 1',notes:['Leitura automática sujeita a erros: confira cada campo na fatura antes de aplicar.'],
 phase:50,group:'B1',classification:'Residencial pleno',special:false,unitTariff:1.4369,tariffWithoutTaxes:1.13,
 measuredKwh:1262,quantityKwh:1262,freeKwh:0,
 items:[{label:'Consumo tarifado · 1262 kWh',amount:1813.35,category:'energy',recurring:true}],taxes:[],history:[],
 recurringTotal:1813.35,nonRecurring:0,netEnergy:1813.35,effectiveAverage:1.4369,reconciledTotal:1813.35,
 reconciliationDifference:0,readingDays:30,previousReading:'',currentReading:'',...over});
const before=bill();
const after=bill({hasSolar:true,
 solar:{gridRegime:'GD2',gridConsumption:1015,injected:944,compensated:999.28,billedConsumption:15.72,
  compensationDebit:0,injectionCredit:0,currentBalance:492.29,expiredCredits:null,history:[],meterReadings:[]},
 reference:'10/2026',consumption:1015,total:569.25,lighting:142.52,tariff:1.326789,fioB:0.288888,
 unitTariff:1.326789,tariffWithoutTaxes:1.04322,measuredKwh:1015,quantityKwh:1015,
 items:[{label:'Energia após a compensação',amount:138.05,category:'energy',recurring:true},
  {label:'Uso da rede / Fio B · lançamento explícito',amount:288.68,category:'other',recurring:true},
  {label:'Iluminação pública / CIP',amount:142.52,category:'fixed',recurring:true}],
 recurringTotal:569.25,netEnergy:426.73,effectiveAverage:0.4204,reconciledTotal:569.25,reconciliationDifference:0});
const draft=(over={})=>({...structuredClone(DEFAULT_INPUT),client:'Gizele Lima Torres',city:'Ananindeua • PA',
 billReviewed:true,billAnalysis:before,billAnalyses:[before],solarComparison:{bill:after,fileName:'conta-10-2026.pdf'},...over});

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
const normalize=s=>s.replace(/\s+/g,' ').trim();
async function extractText(bytes){
 const pdfjs=await import('pdfjs-dist/legacy/build/pdf.mjs');
 const doc=await pdfjs.getDocument({data:bytes}).promise;
 let text='';
 for(let i=1;i<=doc.numPages;i++){const page=await doc.getPage(i);const content=await page.getTextContent();text+=content.items.map(item=>item.str).join(' ')+'\n';}
 return normalize(text);
}

test('fixture CS-2026-8B0827D4: o Raio-X vê a comparação que o documento não via',()=>{
 const d=clientBillSummary(draft());
 assert.equal(d.complete,true);assert.equal(d.before.reference,'08/2025');assert.equal(d.before.total,1813.35);
 assert.equal(d.before.consumption,1262);assert.equal(d.after.reference,'10/2026');assert.equal(d.after.total,569.25);
 assert.equal(d.after.solar.compensated,999.28);assert.equal(d.observed.fioB,288.68);assert.equal(d.observed.lighting,142.52);
 assert.equal(d.difference,1244.10);
});

test('documento público exibe a referência 08/2025 e a comparação antes/depois',()=>{
 const pub=publicProposalData(draft());
 // Referência: "Você paga hoje" usa billAnalysis — período, total e consumo.
 assert.equal(pub.billAnalysis.reference,'08/2025');assert.equal(pub.billAnalysis.total,1813.35);
 assert.equal(pub.billAnalysis.consumption,1262);assert.equal(pub.billAnalysis.recurringTotal,1813.35);
 const ref=financialReference(pub);
 assert.equal(ref.amount,1813.35);assert.equal(ref.kwh,1262);assert.equal(ref.label,'Última fatura · 08/2025');
 // Comparação: resumo pré-calculado da fonte completa (o documento não relê itens).
 assert.deepEqual(pub.billComparison,{before:{reference:'08/2025',total:1813.35,consumption:1262},
  after:{reference:'10/2026',total:569.25,compensatedKwh:999.28,fioB:288.68,lighting:142.52},
  difference:1244.10,complete:true});
 // Nada de identificador atravessa: conta contrato, unidade, documento,
 // endereço, nome de arquivo e notas do leitor ficam fora.
 const dump=JSON.stringify(pub);
 for(const secret of ['3000000000','1000000001','000.000.000-00','Endereço fictício','conta-ficticia.pdf','conta-10-2026.pdf','Leitura automática sujeita a erros'])assert.ok(!dump.includes(secret),`vazamento no documento público: ${secret}`);
});

test('modo cliente ("Ver proposta") mantém a referência e a comparação',()=>{
 const safe=clientSafeProject(draft());
 assert.equal(safe.billAnalysis.total,1813.35);assert.equal(safe.billAnalysis.reference,'08/2025');
 assert.equal(safe.billAnalysis.consumption,1262);
 assert.equal(financialReference(safe).amount,1813.35); // sem "estimativa sem fatura"
 assert.equal(safe.billComparison.difference,1244.10);assert.equal(safe.billComparison.after.total,569.25);
 assert.equal(safe.billComparison.after.fioB,288.68);assert.equal(safe.billComparison.after.lighting,142.52);
 assert.equal(safe.billAnalysis.document,'');assert.equal(safe.billAnalysis.consumerUnit,'');assert.equal(safe.billAnalysis.accountCode,'');
 assert.equal(safe.billText,'');assert.equal(safe.phone,'');assert.equal(safe.margin,0);
});

test('link público reanexa a conta de comparação de outro rascunho da mesma unidade',async()=>{
 const db=database(),now='2026-12-14T09:00:00.000Z';
 // Rascunho com só a referência; a comparação vive em outro rascunho conferido.
 db.sql.prepare('INSERT INTO solar_records VALUES (?,?,?,?,1,?,?)').run('p1','owner-a','proposal',JSON.stringify(draft({billAnalyses:[before],solarComparison:null})),now,now);
 db.sql.prepare('INSERT INTO solar_records VALUES (?,?,?,?,1,?,?)').run('p2','owner-a','proposal',JSON.stringify(draft()),now,now);
 const {token}=await createShare(db,'owner-a','p1',null);
 const resolved=await resolveShare(db,token,new Date('2026-12-14T09:30:00.000Z'));
 assert.ok(resolved);assert.equal(resolved.proposal.billAnalysis.reference,'08/2025');
 assert.equal(resolved.proposal.billComparison.after.reference,'10/2026');
 assert.equal(resolved.proposal.billComparison.after.total,569.25);assert.equal(resolved.proposal.billComparison.difference,1244.10);
 // Outra unidade não cruza: o vínculo é só pela mesma conta contrato.
 db.sql.prepare('INSERT INTO solar_records VALUES (?,?,?,?,1,?,?)').run('p3','owner-a','proposal',JSON.stringify(draft({billAnalysis:{...before,accountCode:'3000000001'},billAnalyses:[],solarComparison:{bill:{...after,accountCode:'3000000001'},fileName:'outra.pdf'}})),now,now);
 const again=await resolveShare(db,token,new Date('2026-12-14T09:31:00.000Z'));
 assert.equal(again.proposal.billComparison.after.reference,'10/2026');
});

test('casos-limite: sem conta segue estimativa; só referência mostra só a referência',()=>{
 const none=publicProposalData({...structuredClone(DEFAULT_INPUT),billAnalysis:null,billAnalyses:[]});
 assert.equal(none.billComparison,null);assert.equal(financialReference(none).amount,null);
 const onlyRef=publicProposalData(draft({billAnalyses:[before],solarComparison:null}));
 assert.equal(onlyRef.billAnalysis.reference,'08/2025');assert.equal(onlyRef.billAnalysis.total,1813.35);
 assert.equal(onlyRef.billComparison.before.reference,'08/2025');assert.equal(onlyRef.billComparison.after,null);
 assert.equal(onlyRef.billComparison.difference,null);
 const safeOnly=clientSafeProject(draft({billAnalyses:[before],solarComparison:null}));
 assert.equal(safeOnly.billAnalysis.total,1813.35);assert.equal(safeOnly.billComparison.after,null);
});

test('PDF exibe as contas reais antes/depois do CS-2026-8B0827D4',async()=>{
 const bytes=await generateProposalPdf(draft(),{issuedAt:'2026-12-14T09:00:00.000Z',code:'CS-2026-8B0827D4'});
 const text=await extractText(bytes);
 for(const expected of ['08/2025','1.813,35','10/2026','569,25','999,28','288,68','142,52','1.244,10'])assert.ok(text.includes(expected),`PDF deveria conter "${expected}"`);
});
