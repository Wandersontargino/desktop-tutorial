import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {leadIntakeSchema,inputSchema} from '../lib/validation.ts';
import {normalizeLeadPayload,draftProposalFromLead,profileFromLead,validBillHistory} from '../lib/lead-intake.ts';
import {createLead} from '../lib/lead-intake-server.ts';
import {stageFromStatus,statusForStage,reconcileCrm,followupTasks,funnelCounts} from '../lib/crm.ts';
import {ensureFollowups,moveStage,listTasks,createTask,setTaskCompleted} from '../lib/crm-server.ts';
import {createShare,setShareEnabled,resolveShare,getShare} from '../lib/proposal-share-server.ts';
import {publicProposalData,shareBlockReason,shareWarning} from '../lib/proposal-share.ts';
import {DEFAULT_INPUT,calculate} from '../lib/solar.ts';

function database(){
 const sql=new DatabaseSync(':memory:');
 sql.exec(`CREATE TABLE solar_records(id TEXT PRIMARY KEY,owner_id TEXT,kind TEXT,payload TEXT,revision INTEGER,created_at TEXT,updated_at TEXT);
 CREATE TABLE lead_intakes(id TEXT PRIMARY KEY,owner_id TEXT,external_id TEXT,source TEXT,payload TEXT,client_id TEXT,proposal_id TEXT,created_at TEXT);
 CREATE UNIQUE INDEX lead_intakes_owner_external ON lead_intakes(owner_id,external_id);
 CREATE TABLE proposal_shares(id TEXT PRIMARY KEY,owner_id TEXT,proposal_id TEXT,token_hash TEXT,enabled INTEGER,expires_at TEXT,view_count INTEGER,last_viewed_at TEXT,created_at TEXT,updated_at TEXT,issued_at TEXT);
 CREATE UNIQUE INDEX proposal_shares_token_hash ON proposal_shares(token_hash);
 CREATE UNIQUE INDEX proposal_shares_owner_proposal ON proposal_shares(owner_id,proposal_id);
 CREATE TABLE proposal_views(id TEXT PRIMARY KEY,share_id TEXT,proposal_id TEXT,viewed_at TEXT);
 CREATE TABLE crm_tasks(id TEXT PRIMARY KEY,owner_id TEXT,proposal_id TEXT,client_id TEXT,title TEXT,due_at TEXT,completed_at TEXT,cancelled_at TEXT,source_key TEXT,created_at TEXT,updated_at TEXT);
 CREATE UNIQUE INDEX crm_tasks_owner_source ON crm_tasks(owner_id,source_key);`);
 class Statement{constructor(query){this.query=query;this.values=[];}bind(...values){this.values=values;return this;}async first(){return sql.prepare(this.query).get(...this.values)||null;}async all(){return {results:sql.prepare(this.query).all(...this.values)};}run(){return {meta:sql.prepare(this.query).run(...this.values)};}}
 return {sql,prepare:q=>new Statement(q),batch:async statements=>{sql.exec('BEGIN');try{const results=statements.map(s=>s.run());sql.exec('COMMIT');return results;}catch(e){sql.exec('ROLLBACK');throw e;}}};
}
const lead=(over={})=>({name:'Cliente Fictício',city:'Ananindeua • PA',billValue:450,source:'simulador',contact:'',phone:'(91) 90000-0000',email:'cliente@example.com',externalId:'sim-1',...over});
const count=(db,table)=>db.sql.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;

test('validação do lead aceita aliases e rejeita conta zerada ou origem inválida',()=>{
 const parsed=leadIntakeSchema.safeParse(normalizeLeadPayload({nome:'Ana',cidade:'Belém • PA',valorConta:300,origem:'simulator',contato:'ana@example.com',idExterno:'x1'}));
 assert.equal(parsed.success,true);assert.equal(parsed.data.source,'simulador');assert.equal(parsed.data.billValue,300);
 assert.equal(leadIntakeSchema.safeParse(normalizeLeadPayload({name:'Ana',city:'Belém',billValue:0,source:'quiz'})).success,false);
 assert.equal(leadIntakeSchema.safeParse(normalizeLeadPayload({name:'Ana',city:'Belém',billValue:100,source:'desconhecida'})).success,false);
 assert.equal(leadIntakeSchema.safeParse(normalizeLeadPayload({city:'Belém',billValue:100})).success,false);
});

test('rascunho do lead contém só dados fornecidos e marca o consumo como estimativa',()=>{
 const draft=draftProposalFromLead(lead(),'2026-12-06T12:00:00.000Z');
 assert.equal(draft.client,'Cliente Fictício');assert.equal(draft.billTotal,450);assert.equal(draft.billConsumption,0);
 assert.equal(draft.status,'Rascunho');assert.equal(draft.crmStage,'novo');
 assert.equal(draft.leadIntake.estimatedConsumption,true);assert.equal(draft.tariffConfirmed,false);assert.equal(draft.costsConfirmed,false);
 assert.equal(draft.document,'');assert.equal(draft.address,'');assert.equal(inputSchema.safeParse(draft).success,true);
 calculate(draft);
});

test('entrada de lead cria cliente e proposta no funil e é idempotente pelo id externo',async()=>{
 const db=database();
 const first=await createLead(db,'owner-a',lead());
 const again=await createLead(db,'owner-a',lead());
 assert.equal(first.replayed,false);assert.equal(again.replayed,true);
 assert.equal(first.proposalId,again.proposalId);assert.equal(first.clientId,again.clientId);
 assert.equal(count(db,'solar_records'),2);assert.equal(count(db,'lead_intakes'),1);
 const proposal=JSON.parse(db.sql.prepare("SELECT payload FROM solar_records WHERE kind='proposal'").get().payload);
 assert.equal(proposal.crmStage,'novo');assert.equal(proposal.clientId,first.clientId);assert.equal(proposal.billTotal,450);
 const second=await createLead(db,'owner-a',lead({externalId:'sim-2',billValue:800}));
 assert.equal(second.reusedClient,true);assert.equal(second.clientId,first.clientId);assert.notEqual(second.proposalId,first.proposalId);
 assert.equal(count(db,'solar_records'),3);
 const otherSource=await createLead(db,'owner-a',lead({source:'quiz'}));
 assert.equal(otherSource.replayed,false);assert.notEqual(otherSource.proposalId,first.proposalId);
 const other=await createLead(db,'owner-b',lead());
 assert.notEqual(other.clientId,first.clientId);assert.notEqual(other.proposalId,first.proposalId);
});

test('etapas do funil mapeiam a situação comercial sem quebrar registros antigos',()=>{
 assert.equal(stageFromStatus('Rascunho'),'novo');assert.equal(stageFromStatus('Enviada'),'proposta_enviada');
 assert.equal(stageFromStatus('Aprovada'),'ganho');assert.equal(stageFromStatus('Perdida'),'perdido');
 assert.equal(statusForStage('contato'),'Rascunho');assert.equal(statusForStage('negociacao'),'Negociação');
 const legacy=reconcileCrm({status:'Enviada'});assert.equal(legacy.crmStage,'proposta_enviada');
 assert.equal('crmStage' in DEFAULT_INPUT,false);
 const opened=reconcileCrm({...DEFAULT_INPUT,status:'Aprovada'});assert.equal(opened.crmStage,'ganho');assert.equal(opened.status,'Aprovada');
 const moved=reconcileCrm({status:'Rascunho',crmStage:'ganho'});assert.equal(moved.status,'Aprovada');
 const archived=reconcileCrm({status:'Arquivada',crmStage:'negociacao'});assert.equal(archived.status,'Arquivada');assert.equal(archived.crmStage,'negociacao');
 const counts=funnelCounts([{status:'Rascunho'},{status:'Rascunho',crmStage:'contato'},{status:'Enviada'},{status:'Arquivada'}]);
 assert.deepEqual(counts,{novo:1,contato:1,proposta_enviada:1,negociacao:0,ganho:0,perdido:0});
});

test('cadência de follow-up usa dias 0/1/3/7/14 e não duplica',async()=>{
 const tasks=followupTasks('p1',new Date('2026-12-06T12:00:00.000Z'));
 assert.deepEqual(tasks.map(t=>t.dueAt.slice(0,10)),['2026-12-06','2026-12-07','2026-12-09','2026-12-13','2026-12-20']);
 assert.equal(tasks[0].dueAt,'2026-12-06T23:59:59.000Z');
 const db=database();
 await ensureFollowups(db,'owner-a','p1','c1',new Date('2026-12-06T12:00:00.000Z'));
 await ensureFollowups(db,'owner-a','p1','c1',new Date('2026-12-06T18:00:00.000Z'));
 assert.equal(count(db,'crm_tasks'),5);
 await ensureFollowups(db,'owner-a','p1','c1',new Date('2026-12-08T12:00:00.000Z'));
 assert.equal(count(db,'crm_tasks'),10);
 assert.equal((await listTasks(db,'owner-a','p1')).length,5);
 const manual=await createTask(db,'owner-a',{proposalId:'p1',title:'Visita técnica',dueAt:'2026-12-10T14:00:00.000Z'}).catch(e=>e);
 assert.match(String(manual.message||manual),/não encontrada/);
 db.sql.prepare('INSERT INTO solar_records VALUES (?,?,?,?,1,?,?)').run('p1','owner-a','proposal',JSON.stringify({...DEFAULT_INPUT,client:'Cliente',clientId:'c1'}),'2026-12-06T00:00:00.000Z','2026-12-06T00:00:00.000Z');
 const created=await createTask(db,'owner-a',{proposalId:'p1',title:'Visita técnica',dueAt:'2026-12-10T14:00:00.000Z'});
 const done=await setTaskCompleted(db,'owner-a',created.id,true);
 assert.ok(done.completedAt);
 assert.equal((await listTasks(db,'owner-a','p1')).length,6);
});

test('mover para proposta enviada cria follow-ups e respeita a revisão otimista',async()=>{
 const db=database(),now='2026-12-06T00:00:00.000Z';
 db.sql.prepare('INSERT INTO solar_records VALUES (?,?,?,?,1,?,?)').run('p1','owner-a','proposal',JSON.stringify({...DEFAULT_INPUT,client:'Cliente',clientId:'c1',status:'Rascunho'}),now,now);
 const moved=await moveStage(db,'owner-a','p1','proposta_enviada',1);
 assert.equal(moved.record.data.status,'Enviada');assert.equal(moved.record.data.crmStage,'proposta_enviada');assert.equal(moved.record.revision,2);
 assert.equal(count(db,'crm_tasks'),5);
 await assert.rejects(moveStage(db,'owner-a','p1','negociacao',1),/outro aparelho/);
 const again=await moveStage(db,'owner-a','p1','negociacao',2);
 assert.equal(again.record.data.status,'Negociação');assert.equal(count(db,'crm_tasks'),5);
 const won=await moveStage(db,'owner-a','p1','ganho',3);
 assert.equal(won.record.data.status,'Aprovada');
 assert.equal((await listTasks(db,'owner-a','p1')).filter(t=>!t.completedAt).length,0);
});

test('link público registra aberturas, revoga, regenera e expira sem vazar dados',async()=>{
 const db=database(),now='2026-12-06T00:00:00.000Z';
 const input={...DEFAULT_INPUT,client:'Cliente Fictício',document:'123.456.789-00',billText:'texto bruto da fatura',consumerUnit:'999888777',margin:30,commission:5,moduleCost:999,supplier:'Fornecedor Interno'};
 db.sql.prepare('INSERT INTO solar_records VALUES (?,?,?,?,1,?,?)').run('p1','owner-a','proposal',JSON.stringify(input),now,now);
 const {token,share}=await createShare(db,'owner-a','p1',null);
 db.sql.prepare('INSERT INTO solar_records VALUES (?,?,?,?,1,?,?)').run('s1','owner-a','settings',JSON.stringify({company:'CoopSun Energy',tagline:'Soluções',representative:'Representante',phone:'(91) 90000-0000',email:'contato@example.com',cnpj:'00.000.000/0001-00',defaultLabor:110,defaultMargin:25}),now,now);
 assert.match(token,/^[a-f0-9]{64}$/);assert.equal(share.viewCount,0);
 const first=await resolveShare(db,token,new Date('2026-12-06T13:00:00.000Z'));
 assert.equal(first.settings.company,'CoopSun Energy');assert.equal('defaultMargin' in first.settings,false);assert.equal('defaultLabor' in first.settings,false);
 assert.equal(first.viewCount,1);assert.equal(first.proposal.client,'Cliente Fictício');
 assert.equal(first.proposal.document,'');assert.equal(first.proposal.billText,'');assert.equal(first.proposal.consumerUnit,'');
 assert.equal(first.proposal.margin,0);assert.equal(first.proposal.commission,0);assert.equal(first.proposal.moduleCost,0);assert.equal(first.proposal.supplier,'');
 const burst=await resolveShare(db,token,new Date('2026-12-06T13:00:30.000Z'));
 assert.equal(burst.viewCount,1);
 const second=await resolveShare(db,token,new Date('2026-12-06T14:00:00.000Z'));
 assert.equal(second.viewCount,2);assert.equal(count(db,'proposal_views'),2);
 assert.equal((await getShare(db,'owner-a','p1')).lastViewedAt,'2026-12-06T14:00:00.000Z');
 await setShareEnabled(db,'owner-a','p1',false);
 assert.equal(await resolveShare(db,token),null);
 const regenerated=await createShare(db,'owner-a','p1',1);
 assert.notEqual(regenerated.token,token);assert.equal(regenerated.share.viewCount,0);assert.equal(await resolveShare(db,token),null);
 assert.ok(await resolveShare(db,regenerated.token,new Date()));
 assert.equal(await resolveShare(db,regenerated.token,new Date(Date.now()+2*24*60*60*1000)),null);
 assert.equal(await resolveShare(db,'token-invalido'),null);
 const publicData=publicProposalData({...input,address:'Rua Fictícia, 123',notes:'observação interna do lead',leadIntake:{source:'simulador',externalId:'x',billValue:450,receivedAt:'2026-12-06T00:00:00.000Z',estimatedConsumption:true,pendingFields:[]}});
 assert.equal(publicData.leadIntake,null);assert.equal(publicData.crmStage,undefined);
 assert.equal(publicData.address,'');assert.equal(publicData.notes,'Valores sujeitos à vistoria e à confirmação das condições de instalação.');
 const withBill=publicProposalData({...input,billAnalysis:{reference:'11/2026',total:450,consumption:409,recurringTotal:450,hasSolar:false,classification:'Residencial baixa renda',document:'123',consumerUnit:'999',accountCode:'ABC',address:'Rua X',items:[{label:'Parcelamento de débitos',amount:50,recurring:true,category:'other'}],taxes:[{name:'ICMS',base:100,rate:18,amount:18}],notes:['nota do leitor'],history:[{period:'2026-11',kwh:409}]}});
 assert.equal(withBill.billAnalysis.classification,'');assert.deepEqual(withBill.billAnalysis.items,[]);assert.deepEqual(withBill.billAnalysis.taxes,[]);assert.deepEqual(withBill.billAnalysis.notes,[]);
 assert.equal(withBill.billAnalysis.total,450);assert.equal(withBill.billAnalysis.consumption,409);assert.equal(withBill.billAnalysis.recurringTotal,450);
 // Histórico mês a mês, vencimento e saldos não atravessam (achado 12); o
 // período (MM/AAAA) atravessa desde 14/12/2026 para o documento exibir a
 // conta de referência ("Você paga hoje · 11/2026").
 assert.deepEqual(withBill.billAnalysis.history,[]);assert.equal(withBill.billAnalysis.reference,'11/2026');assert.equal(withBill.billAnalysis.dueDate,'');
 assert.equal(withBill.billAnalysis.special,false);assert.equal(withBill.billAnalysis.document,'');assert.equal(withBill.billAnalysis.consumerUnit,'');
 assert.equal(calculate(publicData).price,calculate(input).price);
 const fresh=await createShare(db,'owner-a','p1',null);
 assert.ok(await resolveShare(db,fresh.token,new Date()));
 db.sql.prepare("UPDATE solar_records SET payload=? WHERE id='p1'").run(JSON.stringify({...input,status:'Perdida'}));
 assert.equal(await resolveShare(db,fresh.token,new Date()),null);
 await assert.rejects(createShare(db,'owner-a','p1',null),/perdida/);
 db.sql.prepare("UPDATE solar_records SET payload=? WHERE id='p1'").run(JSON.stringify({...input,leadIntake:{source:'quiz',externalId:'q1',billValue:450,receivedAt:'2026-12-06T00:00:00.000Z',estimatedConsumption:true,pendingFields:[]}}));
 await assert.rejects(createShare(db,'owner-a','p1',null),/não conferido/);
});

const billHistory=(last=409)=>{const months=[380,392,401,388,415,430,445,438,420,405,398,last];return months.map((kwh,i)=>{const serial=2025*12+11+i;return {period:`${Math.floor(serial/12)}-${String(serial%12+1).padStart(2,'0')}`,kwh};});};
const billLead=(over={})=>lead({billValue:574.88,source:'direct',externalId:'dm-foto-1',consumptionKwh:409,tariff:1.32,lighting:35,billReference:'11/2026',phase:30,distributor:'Equatorial Pará',classification:'Residencial',history:billHistory(),...over});

test('lead com dados da conta usa o consumo real e reduz as pendências',()=>{
 const draft=draftProposalFromLead(billLead(),'2026-12-08T12:00:00.000Z');
 assert.equal(draft.billConsumption,409);assert.equal(draft.billTotal,574.88);assert.equal(draft.billReference,'11/2026');
 assert.equal(draft.leadIntake.estimatedConsumption,false);assert.equal(draft.leadIntake.consumptionKwh,409);
 assert.deepEqual(draft.leadIntake.pendingFields,['custos','irradiação (HSP)']);
 assert.equal(draft.tariff,1.32);assert.equal(draft.tariffConfirmed,false);assert.match(draft.tariffSource,/confirmada por ele/);
 // CIP pelo motor municipal: Ananindeua residencial na faixa do consumo
 // médio (401–500 kWh) = R$ 71,20; a CIP da fatura (35) fica registrada
 // como evidência em cip.billCip, mas a tabela legal vigente governa.
 assert.equal(draft.lighting,71.20);assert.equal(draft.cip.municipality,'Ananindeua');assert.equal(draft.cip.cipClass,'residencial');assert.equal(draft.cip.billCip,35);
 assert.equal(draft.leadIntake.municipality,'Ananindeua');assert.equal(draft.leadIntake.cipStatus,'legal');assert.equal(draft.leadIntake.cipDeclaredDefault,false);
 assert.equal(draft.phase,30);assert.equal(draft.tariffName,'Equatorial Pará');
 assert.equal(draft.document,'');assert.equal(draft.address,'');assert.equal(draft.consumerUnit,'');
 assert.equal(inputSchema.safeParse(draft).success,true);
 const estimated=draftProposalFromLead(lead({billValue:574.88}),'2026-12-08T12:00:00.000Z');
 // §8.4 (calibração Fio B 14/12/2026): o valor da conta inclui a CIP, então
 // a estimativa desconta a CIP da faixa — 574,88 → 390 kWh (era 433 sem o
 // desconto). Fica abaixo da média real (410,1) porque a CIP real da fatura
 // do exemplo (R$ 35) é menor que a CIP da faixa (R$ 57,03).
 assert.equal(estimated.consumption,390);
 assert.ok(calculate(estimated).avgConsumption<433);
});

test('intake carrega município e classe da CIP, com padrão declarado quando ausentes',()=>{
 const marituba=draftProposalFromLead(billLead({city:'Marituba • PA',municipality:'Marituba'}),'2026-12-08T12:00:00.000Z');
 // Sem tabela: vale a CIP real da fatura (35), dos dois lados.
 assert.equal(marituba.cip.municipality,'Marituba');assert.equal(marituba.lighting,35);assert.equal(marituba.leadIntake.cipStatus,'fatura');
 const semFatura=draftProposalFromLead(lead({city:'Marituba • PA',billValue:574.88}),'2026-12-08T12:00:00.000Z');
 assert.equal(semFatura.leadIntake.cipStatus,'estimativa');
 assert.ok(semFatura.leadIntake.pendingFields.includes('CIP (a confirmar na fatura)'));
 const comercial=draftProposalFromLead(billLead({classification:'Comercial'}),'2026-12-08T12:00:00.000Z');
 assert.equal(comercial.cip.cipClass,'comercial');assert.equal(comercial.lighting,178.21);
 const semDados=draftProposalFromLead({...lead({billValue:574.88}),city:'Cidade Nova'},'2026-12-08T12:00:00.000Z');
 assert.equal(semDados.leadIntake.cipDeclaredDefault,true);
 assert.ok(semDados.leadIntake.pendingFields.includes('município e classe da CIP'));
 const aliases=normalizeLeadPayload({nome:'X',cidade:'Belém',valorConta:600,origem:'direct',municipio:'Santarém',classe:'comercial'});
 assert.equal(aliases.municipality,'Santarém');assert.equal(aliases.cipClass,'comercial');
});
test('histórico de 12 meses vira consumo detalhado por mês do calendário',()=>{
 const draft=draftProposalFromLead(billLead(),'2026-12-08T12:00:00.000Z');
 assert.equal(draft.detailedConsumption,true);
 assert.equal(draft.monthlyConsumption[10],409);
 assert.equal(draft.monthlyConsumption[5],445);
 assert.equal(draft.monthlyConsumption[6],438);
 assert.equal(draft.leadIntake.averageConsumptionKwh,410.1);
 assert.equal(draft.consumption,410.1);
 assert.equal(validBillHistory(billHistory().slice(1)).length,0);
 const partial=draftProposalFromLead(billLead({history:billHistory().slice(1)}),'2026-12-08T12:00:00.000Z');
 assert.equal(partial.detailedConsumption,false);assert.equal(partial.consumption,409);
 const averageOnly=draftProposalFromLead(billLead({history:undefined,averageConsumptionKwh:400}),'2026-12-08T12:00:00.000Z');
 assert.equal(averageOnly.consumption,400);assert.equal(averageOnly.billConsumption,409);
});

test('aliases da conta são normalizados e documento/endereço não atravessam a fronteira',()=>{
 const normalized=normalizeLeadPayload({nome:'Ana',cidade:'Belém • PA',valorConta:'574,88',origem:'instagram',consumo:'409',tarifa:'1,32',cip:'35,00',referencia:'11/2026',fase:'monofasico',concessionaria:'Equatorial Pará',historico:[{periodo:'NOV/26',consumo:'409'}],cpf:'123.456.789-00',endereco:'Rua Fictícia, 123',unidadeConsumidora:'999'});
 assert.equal('cpf' in normalized,false);assert.equal('endereco' in normalized,false);assert.equal('unidadeConsumidora' in normalized,false);
 const parsed=leadIntakeSchema.safeParse(normalized);
 assert.equal(parsed.success,true);
 assert.equal(parsed.data.billValue,574.88);assert.equal(parsed.data.consumptionKwh,409);assert.equal(parsed.data.tariff,1.32);
 assert.equal(parsed.data.phase,30);assert.deepEqual(parsed.data.history,[{period:'2026-11',kwh:409}]);
 assert.equal(leadIntakeSchema.safeParse({...normalized,document:'123'}).success,false);
 assert.equal(leadIntakeSchema.safeParse({...normalized,consumptionKwh:0}).success,false);
 assert.equal(leadIntakeSchema.safeParse({...normalized,phase:40}).success,false);
 assert.equal(leadIntakeSchema.safeParse({...normalized,history:[{period:'2026-11',kwh:409},{period:'2026-11',kwh:400}]}).success,false);
 assert.equal(leadIntakeSchema.safeParse({...normalized,history:[{period:'11/2026',kwh:409}]}).success,false);
});

test('perfil do lead com conta preenche consumo, média e pico sem dados sensíveis',()=>{
 const profile=profileFromLead(billLead());
 assert.equal(profile.lastConsumption,409);assert.equal(profile.averageConsumption,410.1);assert.equal(profile.peakConsumption,445);
 assert.equal(profile.lastBillReference,'11/2026');assert.equal(profile.distributor,'Equatorial Pará');
 assert.equal(profile.document,'');assert.equal(profile.address,'');assert.deepEqual(profile.consumerUnits,[]);
});

test('lead com consumo real sai do bloqueio de estimativa, mas mantém o aviso de premissas',async()=>{
 const draft=draftProposalFromLead(billLead(),'2026-12-08T12:00:00.000Z');
 assert.equal(shareBlockReason(draft),null);
 assert.match(shareWarning(draft),/não confirmadas/);
 const db=database();
 const created=await createLead(db,'owner-a',billLead());
 assert.equal(created.replayed,false);
 const proposal=JSON.parse(db.sql.prepare("SELECT payload FROM solar_records WHERE kind='proposal'").get().payload);
 assert.equal(proposal.leadIntake.estimatedConsumption,false);assert.equal(proposal.billConsumption,409);
 const client=JSON.parse(db.sql.prepare("SELECT payload FROM solar_records WHERE kind='client'").get().payload);
 assert.equal(client.lastConsumption,409);assert.equal(client.averageConsumption,410.1);
 const intake=JSON.parse(db.sql.prepare('SELECT payload FROM lead_intakes').get().payload);
 assert.equal(intake.consumptionKwh,409);
});
