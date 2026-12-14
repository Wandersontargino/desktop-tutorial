// Frente pública — fase 2 (home aberta, simulador aberto, cadastro).
// Todos os nomes, telefones e e-mails abaixo são fictícios (marcados como teste).
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {handlePublicLeadSignup,publicLeadToLeadInput} from '../lib/public-lead.ts';
import {simulatePublicBill} from '../lib/public-simulator.ts';
import {calculate} from '../lib/solar.ts';
import {draftProposalFromLead} from '../lib/lead-intake.ts';
import {isPublicRoute,authorizeRequest,safeReturnPath,loginPath} from '../lib/owner-auth.ts';

function database(){
 const sql=new DatabaseSync(':memory:');
 sql.exec(`CREATE TABLE solar_records(id TEXT PRIMARY KEY,owner_id TEXT,kind TEXT,payload TEXT,revision INTEGER,created_at TEXT,updated_at TEXT);
 CREATE TABLE lead_intakes(id TEXT PRIMARY KEY,owner_id TEXT,external_id TEXT,source TEXT,payload TEXT,client_id TEXT,proposal_id TEXT,created_at TEXT);
 CREATE UNIQUE INDEX lead_intakes_owner_external ON lead_intakes(owner_id,external_id);
 CREATE TABLE lead_replay_alerts(id TEXT PRIMARY KEY,owner_id TEXT,external_id TEXT,source TEXT,expected_summary TEXT,received_summary TEXT,created_at TEXT);
 CREATE TABLE intake_attempts(id TEXT PRIMARY KEY,ip_hash TEXT,success INTEGER,attempted_at TEXT);
 CREATE INDEX intake_attempts_ip_time ON intake_attempts(ip_hash,attempted_at);`);
 class Statement{constructor(query){this.query=query;this.values=[];}bind(...values){this.values=values;return this;}async first(){return sql.prepare(this.query).get(...this.values)||null;}async all(){return {results:sql.prepare(this.query).all(...this.values)};}run(){return {meta:sql.prepare(this.query).run(...this.values)};}}
 return {sql,prepare:q=>new Statement(q),batch:async statements=>{sql.exec('BEGIN');try{const results=statements.map(s=>s.run());sql.exec('COMMIT');return results;}catch(e){sql.exec('ROLLBACK');throw e;}}};
}
const now=()=>new Date('2026-12-14T16:00:00.000Z');
const signup=(over={})=>({name:'Visitante Fictício',phone:'(91) 90000-0000',city:'Ananindeua',interest:'simulacao',email:'',billValue:undefined,website:'',...over});
const signupCall=(db,over={},ipHash='ip-teste')=>handlePublicLeadSignup({db,ownerId:'dono-teste',ipHash,body:signup(over),now:now()});
const seedAttempts=(db,ipHash,n,success)=>{for(let i=0;i<n;i++)db.sql.prepare('INSERT INTO intake_attempts (id,ip_hash,success,attempted_at) VALUES (?,?,?,?)').run(`attempt_${success?'ok':'falha'}_${i}`,ipHash,success?1:0,now().toISOString());};

// ---- (a) rota pública de cadastro ---------------------------------------
test('cadastro público: payload válido grava o lead e devolve só {ok:true}',async()=>{
 const db=database();
 const r=await signupCall(db,{interest:'limpeza',billValue:613.86});
 assert.equal(r.status,201);
 assert.deepEqual(r.body,{ok:true});
 assert.equal(JSON.stringify(r.body).includes('COOPSUN_LEAD_INTAKE_TOKEN'),false);
 const rows=db.sql.prepare('SELECT payload FROM lead_intakes').all();
 assert.equal(rows.length,1);
 const payload=JSON.parse(rows[0].payload);
 assert.equal(payload.name,'Visitante Fictício');
 assert.equal(payload.city,'Ananindeua');
 assert.equal(payload.billValue,613.86);
 assert.equal(payload.interest,'limpeza');
 assert.equal('phone' in payload,false);
 assert.equal('email' in payload,false);
});

test('cadastro público: sem valor da conta, o lead nasce com as pendências de fatura e consumo',async()=>{
 const db=database();
 const r=await signupCall(db);
 assert.equal(r.status,201);
 const proposal=JSON.parse(db.sql.prepare("SELECT payload FROM solar_records WHERE kind='proposal'").get().payload);
 assert.deepEqual(proposal.leadIntake.pendingFields.slice(0,2),['fatura','consumo (kWh)']);
 assert.equal(proposal.leadIntake.estimatedConsumption,true);
});

test('cadastro público: validação rejeita payload inválido sem gravar nada',async()=>{
 const db=database();
 for(const bad of [
  {...signup(),name:''},
  {...signup(),phone:'123'},
  {...signup(),phone:''},
  {...signup(),city:''},
  {...signup(),interest:'desconto'},
  {...signup(),email:'nao-e-email'},
  {...signup(),billValue:-10},
  {...signup(),billValue:0},
  {...signup(),extraField:'x'},
 ]){
  const r=await handlePublicLeadSignup({db,ownerId:'dono-teste',ipHash:`ip-${Math.random()}`,body:bad,now:now()});
  assert.equal(r.status,400,JSON.stringify(bad));
 }
 assert.equal(db.sql.prepare('SELECT COUNT(*) AS n FROM lead_intakes').get().n,0);
 assert.equal(db.sql.prepare('SELECT COUNT(*) AS n FROM solar_records').get().n,0);
});

test('cadastro público: honeypot preenchido recebe 400 genérico e nada é gravado',async()=>{
 const db=database();
 const r=await signupCall(db,{website:'http://spam.example'});
 assert.equal(r.status,400);
 assert.equal(r.body.error,'Não foi possível registrar o cadastro. Confira os dados e tente novamente.');
 assert.equal(db.sql.prepare('SELECT COUNT(*) AS n FROM lead_intakes').get().n,0);
});

test('cadastro público: 60 criações/hora por IP e 10 falhas/15 min bloqueiam com 429',async()=>{
 const db=database();
 seedAttempts(db,'ip-cheio',60,true);
 assert.equal((await signupCall(db,{},'ip-cheio')).status,429);
 const db2=database();
 seedAttempts(db2,'ip-falho',10,false);
 assert.equal((await signupCall(db2,{},'ip-falho')).status,429);
});

test('cadastro público: sem ownerId no ambiente responde 503 e nada é gravado',async()=>{
 const db=database();
 const r=await handlePublicLeadSignup({db,ownerId:'',ipHash:'ip-teste',body:signup(),now:now()});
 assert.equal(r.status,503);
 assert.equal(db.sql.prepare('SELECT COUNT(*) AS n FROM lead_intakes').get().n,0);
});

test('cadastro público: um segundo lead não vaza dados do primeiro',async()=>{
 const db=database();
 assert.equal((await signupCall(db,{name:'Primeiro Fictício',phone:'(91) 91111-1111'})).status,201);
 const r=await signupCall(db,{name:'Segundo Fictício',phone:'(91) 92222-2222'},'ip-outro');
 assert.equal(r.status,201);
 assert.deepEqual(r.body,{ok:true});
 assert.equal(JSON.stringify(r.body).includes('Primeiro'),false);
 assert.equal(JSON.stringify(r.body).includes('91111'),false);
 assert.equal(db.sql.prepare('SELECT COUNT(*) AS n FROM lead_intakes').get().n,2);
});

test('cadastro público: interesse e contato normalizado chegam ao LeadInput',()=>{
 const lead=publicLeadToLeadInput({name:'  Visitante Fictício ',phone:'(91) 90000-0000',city:'Belém',interest:'projeto',email:'',website:''});
 assert.equal(lead.source,'manual');
 assert.equal(lead.interest,'projeto');
 assert.equal(lead.name,'Visitante Fictício');
 assert.equal(lead.billValue,0);
});

// ---- (b) gating: o público abre, o privado segue fechado -----------------
test('gating fase 2: home e cadastro público passam; /app e dados exigem sessão',()=>{
 assert.equal(isPublicRoute('/', 'GET'), true);
 assert.equal(isPublicRoute('/simulador', 'GET'), true);
 assert.equal(isPublicRoute('/cadastro', 'GET'), true);
 assert.equal(isPublicRoute('/app', 'GET'), false);
 assert.equal(isPublicRoute('/api/leads/public', 'POST'), true);
 assert.equal(isPublicRoute('/api/leads/public', 'GET'), false);
 assert.equal(isPublicRoute('/api/leads/intake', 'POST'), true);
 assert.equal(isPublicRoute('/api/records', 'GET'), false);
 assert.equal(isPublicRoute('/api/records', 'POST'), false);
 assert.equal(isPublicRoute('/p/token-publico', 'GET'), true);
 assert.deepEqual(authorizeRequest({pathname:'/app',method:'GET',hasSession:false}),{allowed:false,status:401});
 assert.deepEqual(authorizeRequest({pathname:'/api/leads/public',method:'POST',hasSession:false}),{allowed:true});
 assert.deepEqual(authorizeRequest({pathname:'/',method:'GET',hasSession:false}),{allowed:true});
 assert.deepEqual(authorizeRequest({pathname:'/api/records',method:'GET',hasSession:false}),{allowed:false,status:401});
});

test('gating fase 2: login volta para a área privada /app por padrão',()=>{
 assert.equal(loginPath(),'/login?return_to=%2Fapp');
 assert.equal(loginPath('/app'),'/login?return_to=%2Fapp');
 assert.equal(safeReturnPath('/app'),'/app');
 assert.equal(safeReturnPath('/'),'/');
});

// ---- (c) simulador público usa os mesmos cálculos ------------------------
test('simulador público: mesmos números de calculate() sobre o rascunho do lead',()=>{
 const input={billValue:613.86};
 const got=simulatePublicBill(input);
 const draft=draftProposalFromLead({name:'',city:'Ananindeua • PA',billValue:613.86,source:'simulador',contact:'',phone:'',email:'',externalId:''},new Date().toISOString());
 const c=calculate(draft);
 assert.equal(got.consumptionKwh,Math.round(c.avgConsumption*100)/100);
 assert.equal(got.kwp,Math.round(c.kwp*100)/100);
 assert.equal(got.modules,c.modules);
 assert.equal(got.billWithSolar,Math.round(c.after*100)/100);
 assert.equal(got.monthlySavings,Math.round(c.monthlySavings*100)/100);
 assert.equal(got.partial,true);
 assert.equal(got.consumptionEstimated,true);
});

test('simulador público: caso de referência (R$ 613,86) estima ~409 kWh e economia positiva',()=>{
 const got=simulatePublicBill({billValue:613.86});
 assert.ok(got.consumptionKwh>380&&got.consumptionKwh<430,`consumo estimado ${got.consumptionKwh} kWh fora da faixa do caso verificado (409 kWh)`);
 assert.ok(got.billWithSolar<got.billValue);
 assert.ok(got.monthlySavings>0);
 assert.ok(got.kwp>0&&got.modules>0);
});

test('simulador público: consumo informado é usado, não estimado',()=>{
 const got=simulatePublicBill({billValue:613.86,consumptionKwh:409});
 assert.equal(got.consumptionEstimated,false);
 assert.equal(got.consumptionKwh,409);
});

test('simulador público: valor inválido é rejeitado sem inventar número',()=>{
 for(const bad of [{billValue:0},{billValue:-50},{billValue:NaN},{billValue:2e6},{billValue:613.86,consumptionKwh:0}]){
  assert.throws(()=>simulatePublicBill(bad));
 }
});

// ---- (d) portão de cadastro das ferramentas (fase 3) ----------------------
// Decisão do dono 14/12 ~16:41: a informação continua aberta, mas para USAR
// as ferramentas gratuitas (simulador) é preciso se cadastrar primeiro.
// O portão é de funil, não de segurança: o marcador vive só no navegador
// (localStorage `coopsun_registrado`); a área privada continua sendo a única
// parte com autenticação de verdade.
import {isRegistered,markRegistered,REGISTRATION_MARKER_KEY,rememberRegisteredName,registeredName} from '../lib/registration-gate.ts';
import {readFileSync} from 'node:fs';

class FakeStorage{
 constructor(){this.map=new Map();}
 getItem(k){return this.map.has(k)?this.map.get(k):null;}
 setItem(k,v){this.map.set(k,v);}
}

test('portão: sem marcador o visitante não está registrado; após marcar, está',()=>{
 const storage=new FakeStorage();
 assert.equal(isRegistered(storage),false);
 markRegistered(storage);
 assert.equal(isRegistered(storage),true);
 assert.equal(storage.getItem(REGISTRATION_MARKER_KEY),'1');
});

test('portão: marcador com outro valor não registra; storage ausente ou quebrado não quebra',()=>{
 const storage=new FakeStorage();
 storage.setItem(REGISTRATION_MARKER_KEY,'sim');
 assert.equal(isRegistered(storage),false);
 assert.equal(isRegistered(null),false);
 assert.equal(isRegistered(undefined),false);
 assert.equal(isRegistered({getItem(){throw new Error('sem storage');}}),false);
 assert.doesNotThrow(()=>markRegistered(null));
 assert.doesNotThrow(()=>markRegistered({setItem(){throw new Error('sem storage');}}));
});

test('portão: nome do cadastro é guardado e volta para o campo do resumo (mensagem identificada)',()=>{
 const storage=new FakeStorage();
 assert.equal(registeredName(storage),null);
 rememberRegisteredName(storage,'  Maria da Silva  ');
 assert.equal(registeredName(storage),'Maria da Silva');
 assert.equal(registeredName(null),null);
 const empty=new FakeStorage();
 rememberRegisteredName(empty,'   ');
 assert.equal(registeredName(empty),null);
 assert.equal(registeredName({getItem(){throw new Error('sem storage');}}),null);
 assert.doesNotThrow(()=>rememberRegisteredName(null,'Maria'));
 assert.doesNotThrow(()=>rememberRegisteredName({setItem(){throw new Error('sem storage');}},'Maria'));
 // Fiação: o formulário devolve o nome ao pai e o simulador o põe no campo do resumo.
 const simulator=readFileSync(new URL('../app/simulador/public-simulator.tsx',import.meta.url),'utf8');
 const form=readFileSync(new URL('../app/cadastro/lead-signup-form.tsx',import.meta.url),'utf8');
 assert.ok(form.includes('rememberRegisteredName'),'formulário guarda o nome do cadastro');
 assert.ok(form.includes('onRegistered(name'),'formulário devolve o nome ao pai');
 assert.ok(simulator.includes('registeredName'),'simulador lê o nome guardado');
 assert.ok(simulator.includes('setName(signedName'),'simulador põe o nome do cadastro no campo do resumo');
});

test('portão: o marcador é o mesmo usado pelo simulador e pelo formulário de cadastro',()=>{
 const simulator=readFileSync(new URL('../app/simulador/public-simulator.tsx',import.meta.url),'utf8');
 const form=readFileSync(new URL('../app/cadastro/lead-signup-form.tsx',import.meta.url),'utf8');
 assert.ok(simulator.includes("from '@/lib/registration-gate'"),'simulador importa o portão');
 assert.ok(simulator.includes('isRegistered'),'simulador consulta o marcador antes de rodar a análise');
 assert.ok(simulator.includes('LeadSignupForm'),'simulador embute o formulário de cadastro');
 assert.ok(simulator.includes('prefillBillValue'),'simulador preserva o valor da conta digitado no cadastro');
 assert.ok(simulator.includes('onRegistered'),'simulador roda a análise após o cadastro');
 assert.ok(form.includes('markRegistered'),'formulário grava o marcador após o sucesso');
 assert.ok(form.includes('onRegistered'),'formulário devolve o controle ao pai quando embutido');
 assert.ok(!simulator.includes('sem cadastro'),'simulador não promete mais uso sem cadastro');
});

test('portão: home tem a entrada clara para as ferramentas gratuitas; /simulador e /cadastro sem promessa de uso sem cadastro',()=>{
 const home=readFileSync(new URL('../app/page.tsx',import.meta.url),'utf8');
 const simuladorPage=readFileSync(new URL('../app/simulador/page.tsx',import.meta.url),'utf8');
 const cadastroPage=readFileSync(new URL('../app/cadastro/page.tsx',import.meta.url),'utf8');
 assert.ok(home.includes('Cadastre-se e acesse as ferramentas gratuitas'),'home anuncia o cadastro das ferramentas');
 assert.ok(simuladorPage.includes('cadastre-se e use as ferramentas gratuitas'),'página do simulador anuncia o cadastro');
 assert.ok(!simuladorPage.includes('sem cadastro'),'página do simulador não promete uso sem cadastro');
 assert.ok(cadastroPage.includes('sem passar pelo cadastro de novo'),'cadastro explica que o próximo uso é direto');
});

test('portão: informação, novidades e hub continuam abertos — nenhuma referência ao portão neles',()=>{
 const home=readFileSync(new URL('../app/page.tsx',import.meta.url),'utf8');
 const hub=home.slice(home.indexOf('Novidades e produções'));
 assert.ok(!hub.includes('registration-gate')&&!hub.includes('coopsun_registrado'),'hub não passa pelo portão');
 assert.ok(home.includes('https://youtu.be/rLj50jEUB6I'),'hub continua com os links abertos');
});
