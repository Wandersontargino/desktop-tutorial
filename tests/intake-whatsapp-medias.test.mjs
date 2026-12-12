// Testes dos achados MÉDIOS 8, 9, 10 e 11 da auditoria de segurança de
// 2026-12-12 (intake de leads + webhook do WhatsApp). Todos os números,
// nomes e telefones abaixo são fictícios (marcados como teste).
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHmac} from 'node:crypto';
import {createLead} from '../lib/lead-intake-server.ts';
import {readWhatsAppConfig,FIRST_REPLY_TEXT} from '../lib/whatsapp/config.ts';
import {classifyMessage,isOptOutMessage} from '../lib/whatsapp/filter.ts';
import {hashWaId} from '../lib/whatsapp/signature.ts';
import {handlePost,processWebhookPayload,COMMERCIAL_WINDOW_MS} from '../lib/whatsapp/webhook.ts';
import {resolveIntakeToken,tokenScopeAllowsSource} from '../lib/intake-tokens.ts';
import {checkIntakeSuccessLimits,MAX_SUCCESS_PER_IP_PER_HOUR,MAX_SUCCESS_GLOBAL_PER_HOUR} from '../lib/intake-limits.ts';
import {purgeExpiredData,RETENTION_DAYS} from '../lib/retention.ts';
import {hashIp} from '../lib/privacy-hash.ts';

function database(){
 const sql=new DatabaseSync(':memory:');
 sql.exec(`CREATE TABLE solar_records(id TEXT PRIMARY KEY,owner_id TEXT,kind TEXT,payload TEXT,revision INTEGER,created_at TEXT,updated_at TEXT);
 CREATE TABLE lead_intakes(id TEXT PRIMARY KEY,owner_id TEXT,external_id TEXT,source TEXT,payload TEXT,client_id TEXT,proposal_id TEXT,created_at TEXT);
 CREATE UNIQUE INDEX lead_intakes_owner_external ON lead_intakes(owner_id,external_id);
 CREATE TABLE lead_replay_alerts(id TEXT PRIMARY KEY,owner_id TEXT,external_id TEXT,source TEXT,expected_summary TEXT,received_summary TEXT,created_at TEXT);
 CREATE INDEX lead_replay_alerts_owner_created ON lead_replay_alerts(owner_id,created_at);
 CREATE TABLE intake_attempts(id TEXT PRIMARY KEY,ip_hash TEXT,success INTEGER,attempted_at TEXT);
 CREATE INDEX intake_attempts_ip_time ON intake_attempts(ip_hash,attempted_at);
 CREATE TABLE whatsapp_events(id TEXT PRIMARY KEY,wamid TEXT,wa_id_hash TEXT,event_type TEXT,message_type TEXT,decision TEXT,reason TEXT,event_at TEXT,received_at TEXT);
 CREATE UNIQUE INDEX whatsapp_events_wamid ON whatsapp_events(wamid);
 CREATE TABLE whatsapp_conversations(wa_id TEXT PRIMARY KEY,wa_id_hash TEXT,state TEXT,greeted_at TEXT,lead_id TEXT,client_id TEXT,proposal_id TEXT,collected_name TEXT,collected_city TEXT,collected_bill_value REAL,collected_home_ownership TEXT,first_seen_at TEXT,last_seen_at TEXT,updated_at TEXT);
 CREATE TABLE whatsapp_outbound(id TEXT PRIMARY KEY,wa_id TEXT,kind TEXT,template_name TEXT,provider_message_id TEXT,status TEXT,error TEXT,created_at TEXT);
 CREATE TABLE proposal_views(id TEXT PRIMARY KEY,share_id TEXT,proposal_id TEXT,viewed_at TEXT);`);
 class Statement{constructor(query){this.query=query;this.values=[];}bind(...values){this.values=values;return this;}async first(){return sql.prepare(this.query).get(...this.values)||null;}async all(){return {results:sql.prepare(this.query).all(...this.values)};}run(){return {meta:sql.prepare(this.query).run(...this.values)};}}
 return {sql,prepare:q=>new Statement(q),batch:async statements=>{sql.exec('BEGIN');try{const results=statements.map(s=>s.run());sql.exec('COMMIT');return results;}catch(e){sql.exec('ROLLBACK');throw e;}}};
}
const count=(db,table)=>db.sql.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
const now=()=>new Date('2026-12-08T15:00:00.000Z');
const lead=(over={})=>({name:'Cliente Fictício',city:'Ananindeua • PA',billValue:450,source:'simulador',contact:'',phone:'(91) 90000-0000',email:'cliente@example.com',externalId:'sim-1',...over});
const config=(over={})=>readWhatsAppConfig({WHATSAPP_VERIFY_TOKEN:'token-teste',WHATSAPP_APP_SECRET:'segredo-teste',WHATSAPP_API_ENABLED:'true',COOPSUN_LEAD_INTAKE_OWNER_ID:'owner-teste',...over});
function payload({from='5591900000001',id='wamid.teste-1',text='',type='text',profileName='Contato Teste'}={}){
 const message={from,id,timestamp:'1765200000',type};
 if(type==='text')message.text={body:text};
 return {object:'whatsapp_business_account',entry:[{id:'waba-teste',changes:[{field:'messages',value:{messaging_product:'whatsapp',metadata:{phone_number_id:'1234567890'},contacts:[{wa_id:from,profile:{name:profileName}}],messages:[message]}}]}]};
}
const sign=(body,secret='segredo-teste')=>`sha256=${createHmac('sha256',secret).update(body).digest('hex')}`;
const seedAttempts=(db,ipHash,n,success,at)=>{for(let i=0;i<n;i++)db.sql.prepare('INSERT INTO intake_attempts (id,ip_hash,success,attempted_at) VALUES (?,?,?,?)').run(`attempt_${success?'ok':'falha'}_${ipHash.slice(0,8)}_${i}`,ipHash,success?1:0,at);};

// ---- Achado 8: limite também em sucesso + expurgo -----------------------
test('achado 8: sucesso em excesso por IP e global é recusado pelo limite',async()=>{
 const db=database(),at=now().toISOString();
 assert.deepEqual(await checkIntakeSuccessLimits(db,'ip-teste',now()),{allowed:true});
 seedAttempts(db,'ip-teste',MAX_SUCCESS_PER_IP_PER_HOUR,1,at);
 assert.deepEqual(await checkIntakeSuccessLimits(db,'ip-teste',now()),{allowed:false,scope:'ip'});
 // Outro IP ainda passa no limite por IP, mas o global trava quando cheio:
 // 60 sucessos em 3 IPs + 20 num quarto = 200 no total.
 seedAttempts(db,'ip-a',MAX_SUCCESS_PER_IP_PER_HOUR,1,at);
 seedAttempts(db,'ip-b',MAX_SUCCESS_PER_IP_PER_HOUR,1,at);
 seedAttempts(db,'ip-c',MAX_SUCCESS_PER_IP_PER_HOUR,1,at);
 seedAttempts(db,'ip-d',MAX_SUCCESS_GLOBAL_PER_HOUR-3*MAX_SUCCESS_PER_IP_PER_HOUR,1,at);
 assert.deepEqual(await checkIntakeSuccessLimits(db,'ip-outro',now()),{allowed:false,scope:'global'});
 // Sucessos fora da janela de 1h não contam.
 const old=new Date(now().getTime()-61*60*1000).toISOString();
 const db2=database();seedAttempts(db2,'ip-teste',MAX_SUCCESS_PER_IP_PER_HOUR,1,old);
 assert.deepEqual(await checkIntakeSuccessLimits(db2,'ip-teste',now()),{allowed:true});
 // Falhas não contam no limite de sucesso.
 const db3=database();seedAttempts(db3,'ip-teste',MAX_SUCCESS_PER_IP_PER_HOUR,0,at);
 assert.deepEqual(await checkIntakeSuccessLimits(db3,'ip-teste',now()),{allowed:true});
});

test('achado 8: expurgo remove metadados antigos e preserva os recentes',async()=>{
 const db=database();
 const old=new Date(now().getTime()-(RETENTION_DAYS+1)*24*60*60*1000).toISOString();
 const fresh=now().toISOString();
 db.sql.prepare("INSERT INTO intake_attempts (id,ip_hash,success,attempted_at) VALUES ('a-antiga','ip-x',1,?),('a-recente','ip-x',1,?)").run(old,fresh);
 db.sql.prepare("INSERT INTO whatsapp_events (id,wamid,wa_id_hash,event_type,message_type,decision,reason,event_at,received_at) VALUES ('e-antigo','w1','h','message','text','ignorado_pessoal','x','',?),('e-recente','w2','h','message','text','ignorado_pessoal','x','',?)").run(old,fresh);
 db.sql.prepare("INSERT INTO whatsapp_outbound (id,wa_id,kind,template_name,provider_message_id,status,error,created_at) VALUES ('o-antigo','5591900000001','text',NULL,NULL,'enviado',NULL,?),('o-recente','5591900000001','text',NULL,NULL,'enviado',NULL,?)").run(old,fresh);
 db.sql.prepare("INSERT INTO proposal_views (id,share_id,proposal_id,viewed_at) VALUES ('v-antiga','s1','p1',?),('v-recente','s1','p1',?)").run(old,fresh);
 db.sql.prepare("INSERT INTO lead_replay_alerts (id,owner_id,external_id,source,expected_summary,received_summary,created_at) VALUES ('r-antigo','o','e','simulador','{}','{}',?),('r-recente','o','e','simulador','{}','{}',?)").run(old,fresh);
 await purgeExpiredData(db,now());
 assert.equal(count(db,'intake_attempts'),1);
 assert.equal(count(db,'whatsapp_events'),1);
 assert.equal(count(db,'whatsapp_outbound'),1);
 assert.equal(count(db,'proposal_views'),1);
 assert.equal(count(db,'lead_replay_alerts'),1);
 assert.equal(db.sql.prepare('SELECT id FROM intake_attempts').get().id,'a-recente');
});

// ---- Achado 9: token por origem + replay divergente ----------------------
test('achado 9: token por origem só vale para a própria origem; legado vale para todas',async()=>{
 const env={
  COOPSUN_LEAD_INTAKE_TOKEN:'token-legado-com-mais-de-24-caracteres',
  COOPSUN_LEAD_INTAKE_TOKEN_SIMULADOR:'token-simulador-com-mais-de-24-caracteres',
  COOPSUN_LEAD_INTAKE_TOKEN_QUIZ:'token-quiz-com-mais-de-24-caracteres',
 };
 assert.deepEqual(await resolveIntakeToken('token-simulador-com-mais-de-24-caracteres',env),{scope:'simulador'});
 assert.deepEqual(await resolveIntakeToken('token-quiz-com-mais-de-24-caracteres',env),{scope:'quiz'});
 assert.deepEqual(await resolveIntakeToken('token-legado-com-mais-de-24-caracteres',env),{scope:'legacy'});
 assert.deepEqual(await resolveIntakeToken('token-qualquer',env),{scope:null});
 assert.deepEqual(await resolveIntakeToken('',env),{scope:null});
 assert.equal(tokenScopeAllowsSource('simulador','simulador'),true);
 assert.equal(tokenScopeAllowsSource('simulador','quiz'),false);
 assert.equal(tokenScopeAllowsSource('legacy','quiz'),true);
 assert.equal(tokenScopeAllowsSource('legacy','whatsapp'),true); // whatsapp é interno; a rota HTTP valida o enum do schema
 assert.equal(tokenScopeAllowsSource(null,'simulador'),false);
});

test('achado 9: replay idêntico não alerta; replay divergente grava alerta e sinaliza',async()=>{
 const db=database();
 const first=await createLead(db,'owner-a',lead());
 assert.equal(first.replayed,false);assert.equal(first.replayDivergent,undefined);
 const same=await createLead(db,'owner-a',lead());
 assert.equal(same.replayed,true);assert.equal(same.replayDivergent,undefined);
 assert.equal(count(db,'lead_replay_alerts'),0);
 // Mesmo externalId, outro cliente/valor: pré-registro ou reenvio divergente.
 const divergent=await createLead(db,'owner-a',lead({name:'Outro Nome',billValue:900}));
 assert.equal(divergent.replayed,true);assert.equal(divergent.replayDivergent,true);
 assert.equal(count(db,'lead_replay_alerts'),1);
 const alert=db.sql.prepare('SELECT * FROM lead_replay_alerts').get();
 assert.equal(alert.external_id,'simulador:sim-1');assert.equal(alert.source,'simulador');
 assert.match(alert.expected_summary,/Cliente Fictício/);assert.match(alert.received_summary,/Outro Nome/);
 assert.equal(count(db,'lead_intakes'),1);assert.equal(count(db,'solar_records'),2);
 // O mesmo replay divergente repetido não duplica o alerta.
 const again=await createLead(db,'owner-a',lead({name:'Outro Nome',billValue:900}));
 assert.equal(again.replayDivergent,true);assert.equal(count(db,'lead_replay_alerts'),1);
});

// ---- Achado 10: expiração, opt-out e palavras genéricas ------------------
test('achado 10: palavras genéricas em frase pessoal não capturam; palavra isolada de campanha ainda vale',()=>{
 assert.equal(classifyMessage({text:'que horas são?'}).commercial,false);
 assert.equal(classifyMessage({text:'tá fazendo sol hoje'}).commercial,false);
 assert.equal(classifyMessage({text:'liga o ar, tá quente'}).commercial,false);
 assert.equal(classifyMessage({text:'minha conta no banco venceu'}).commercial,false);
 assert.equal(classifyMessage({text:'chego aí solto, me espera'}).commercial,false);
 assert.equal(classifyMessage({text:'HORA'}).commercial,true); // resposta isolada de campanha
 assert.equal(classifyMessage({text:'CONTA'}).commercial,true);
 assert.equal(classifyMessage({text:'SOL'}).commercial,true);
 assert.equal(classifyMessage({text:'SIMULAÇÃO'}).commercial,true);
 assert.equal(classifyMessage({text:'Minha conta de luz veio alta, vocês fazem orçamento de energia solar?'}).commercial,true);
 assert.equal(classifyMessage({text:'conta de luz'}).commercial,true);
});

test('achado 10: pare/sair/cancelar é opt-out; conversa comercial expira em 24h',async()=>{
 assert.equal(isOptOutMessage('PARE'),true);
 assert.equal(isOptOutMessage('sair'),true);
 assert.equal(isOptOutMessage('quero cancelar'),true);
 assert.equal(isOptOutMessage('não quero receber mensagens'),true);
 assert.equal(isOptOutMessage('vou sair daqui a pouco'),false);
 assert.equal(isOptOutMessage('oi, tudo bem?'),false);
 assert.equal(COMMERCIAL_WINDOW_MS,24*60*60*1000);
 const db=database(),sent=[];
 const deps={sendTextFn:async(waId,text)=>{sent.push({waId,text});return {ok:true,messageId:'wamid.saida-1'};},now};
 // Abre a conversa comercial e cria o lead (caminho feliz).
 await processWebhookPayload(db,config(),payload({id:'wamid.a1',text:'SIMULAÇÃO'}),deps);
 await processWebhookPayload(db,config(),payload({id:'wamid.a2',text:'Meu nome é Ana Fictícia, moro em Ananindeua, casa própria, minha conta é R$ 450'}),deps);
 assert.equal(sent.length,1);assert.equal(count(db,'lead_intakes'),1);
 // Dentro da janela, resposta sem palavra-chave continua comercial.
 const inside=await processWebhookPayload(db,config(),payload({id:'wamid.a3',text:'obrigado!'}),deps);
 assert.equal(inside.commercial,1);assert.equal(inside.ignored,0);
 // Opt-out no meio da conversa: registra, não responde, não cria lead novo.
 const optout=await processWebhookPayload(db,config(),payload({id:'wamid.a4',text:'PARE'}),deps);
 assert.equal(optout.ignored,1);assert.equal(sent.length,1);
 assert.equal(db.sql.prepare('SELECT state FROM whatsapp_conversations').get().state,'optout');
 assert.equal(db.sql.prepare("SELECT decision FROM whatsapp_events WHERE wamid='wamid.a4'").get().decision,'optout_registrado');
 // Com opt-out, mensagem pessoal não reabre; palavra de campanha reabre.
 const afterOpt=await processWebhookPayload(db,config(),payload({id:'wamid.a5',text:'obrigado!'}),deps);
 assert.equal(afterOpt.ignored,1);assert.equal(sent.length,1);
 const reopen=await processWebhookPayload(db,config(),payload({id:'wamid.a6',text:'SIMULAÇÃO'}),deps);
 assert.equal(reopen.commercial,1);assert.equal(sent.length,2); // nova saudação ao reengajar
 assert.equal(db.sql.prepare('SELECT state FROM whatsapp_conversations').get().state,'aguardando_dados');
 // Conversa expirada (>24h sem interação comercial) exige nova intenção.
 db.sql.prepare('UPDATE whatsapp_conversations SET last_seen_at=?').run(new Date(now().getTime()-25*60*60*1000).toISOString());
 const expired=await processWebhookPayload(db,config(),payload({id:'wamid.a7',text:'obrigado!'}),deps);
 assert.equal(expired.ignored,1);assert.equal(expired.commercial,0);assert.equal(sent.length,2);
 const fresh=await processWebhookPayload(db,config(),payload({id:'wamid.a8',text:'quero uma simulação de energia solar'}),deps);
 assert.equal(fresh.commercial,1);
});

// ---- Achado 11: HMAC com segredo + retenção -------------------------------
test('achado 11: hash com segredo usa HMAC e difere do legado; sem segredo mantém compat',async()=>{
 const secret='segredo-de-hash-com-mais-de-24-caracteres';
 const hmac=await hashWaId('5591900000001',secret);
 assert.ok(hmac.startsWith('hmac:'));
 assert.equal(hmac,`hmac:${createHmac('sha256',secret).update('whatsapp-wa-id:5591900000001').digest('hex')}`);
 assert.equal(await hashWaId('5591900000001'),await hashWaId('5591900000001')); // legado determinístico
 assert.notEqual(hmac,await hashWaId('5591900000001'));
 assert.notEqual(await hashWaId('5591900000001',secret),await hashWaId('5591900000002',secret));
 assert.equal(await hashWaId('5591900000001','curto'),await hashWaId('5591900000001')); // segredo curto = legado
 const ipHmac=await hashIp('192.0.2.10',secret);
 assert.ok(ipHmac.startsWith('hmac:'));
 assert.notEqual(ipHmac,await hashIp('192.0.2.10'));
 assert.equal(await hashIp('192.0.2.10'),await hashIp('192.0.2.10'));
});

test('achado 11: webhook grava o hash HMAC quando o segredo está configurado',async()=>{
 const db=database();
 const body=JSON.stringify(payload({text:'SIMULAÇÃO'}));
 const withSecret=await handlePost(db,config({COOPSUN_HASH_SECRET:'segredo-de-hash-com-mais-de-24-caracteres'}),body,sign(body),{sendTextFn:async()=>({ok:true}),now});
 assert.equal(withSecret.status,200);
 const event=db.sql.prepare('SELECT wa_id_hash FROM whatsapp_events').get();
 assert.ok(event.wa_id_hash.startsWith('hmac:'));
 assert.equal(event.wa_id_hash,await hashWaId('5591900000001','segredo-de-hash-com-mais-de-24-caracteres'));
 assert.equal(JSON.stringify(event).includes('5591900000001'),false);
});
