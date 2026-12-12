import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHmac} from 'node:crypto';
import {readWhatsAppConfig,FIRST_REPLY_TEXT} from '../lib/whatsapp/config.ts';
import {verifyWebhookSubscription,verifySignature,hashWaId} from '../lib/whatsapp/signature.ts';
import {classifyMessage,normalizeText} from '../lib/whatsapp/filter.ts';
import {parseWebhookPayload,extractLeadData} from '../lib/whatsapp/messages.ts';
import {sendText,sendTemplate} from '../lib/whatsapp/send.ts';
import {FOLLOWUP_TEMPLATES,followupTemplateParams,sendFollowupTemplate} from '../lib/whatsapp/templates.ts';
import {handlePost,handleVerification,processWebhookPayload} from '../lib/whatsapp/webhook.ts';

// Todos os números e nomes abaixo são fictícios (marcados como teste).
function database(){
 const sql=new DatabaseSync(':memory:');
 sql.exec(`CREATE TABLE solar_records(id TEXT PRIMARY KEY,owner_id TEXT,kind TEXT,payload TEXT,revision INTEGER,created_at TEXT,updated_at TEXT);
 CREATE TABLE lead_intakes(id TEXT PRIMARY KEY,owner_id TEXT,external_id TEXT,source TEXT,payload TEXT,client_id TEXT,proposal_id TEXT,created_at TEXT);
 CREATE UNIQUE INDEX lead_intakes_owner_external ON lead_intakes(owner_id,external_id);
 CREATE TABLE whatsapp_events(id TEXT PRIMARY KEY,wamid TEXT,wa_id_hash TEXT,event_type TEXT,message_type TEXT,decision TEXT,reason TEXT,event_at TEXT,received_at TEXT);
 CREATE UNIQUE INDEX whatsapp_events_wamid ON whatsapp_events(wamid);
 CREATE TABLE whatsapp_conversations(wa_id TEXT PRIMARY KEY,wa_id_hash TEXT,state TEXT,greeted_at TEXT,lead_id TEXT,client_id TEXT,proposal_id TEXT,collected_name TEXT,collected_city TEXT,collected_bill_value REAL,collected_home_ownership TEXT,first_seen_at TEXT,last_seen_at TEXT,updated_at TEXT);
 CREATE TABLE whatsapp_outbound(id TEXT PRIMARY KEY,wa_id TEXT,kind TEXT,template_name TEXT,provider_message_id TEXT,status TEXT,error TEXT,created_at TEXT);`);
 class Statement{constructor(query){this.query=query;this.values=[];}bind(...values){this.values=values;return this;}async first(){return sql.prepare(this.query).get(...this.values)||null;}async all(){return {results:sql.prepare(this.query).all(...this.values)};}run(){return {meta:sql.prepare(this.query).run(...this.values)};}}
 return {sql,prepare:q=>new Statement(q),batch:async statements=>{sql.exec('BEGIN');try{const results=statements.map(s=>s.run());sql.exec('COMMIT');return results;}catch(e){sql.exec('ROLLBACK');throw e;}}};
}
const config=(over={})=>readWhatsAppConfig({WHATSAPP_VERIFY_TOKEN:'token-teste',WHATSAPP_APP_SECRET:'segredo-teste',WHATSAPP_ACCESS_TOKEN:'acesso-teste',WHATSAPP_PHONE_NUMBER_ID:'1234567890',COOPSUN_LEAD_INTAKE_OWNER_ID:'owner-teste',...over});
const enabledConfig=()=>config({WHATSAPP_API_ENABLED:'true'});
const count=(db,table)=>db.sql.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
const now=()=>new Date('2026-12-08T15:00:00.000Z');
// Payload no formato da Meta (fictício).
function payload({from='5591900000001',id='wamid.teste-1',text='',type='text',referral=false,button=false,profileName='Contato Teste'}={}){
 const message={from,id,timestamp:'1765200000',type};
 if(type==='text')message.text={body:text};
 if(type==='image')message.image={caption:text,id:'media-teste'};
 if(button){message.type='button';message.button={text:text||'Quero simulação',payload:'simulacao'};}
 if(referral)message.referral={source_type:'ad',source_id:'anuncio-teste',headline:'Teste'};
 return {object:'whatsapp_business_account',entry:[{id:'waba-teste',changes:[{field:'messages',value:{messaging_product:'whatsapp',metadata:{phone_number_id:'1234567890'},contacts:[{wa_id:from,profile:{name:profileName}}],messages:[message]}}]}]};
}
const sign=(body,secret='segredo-teste')=>`sha256=${createHmac('sha256',secret).update(body).digest('hex')}`;

test('verificação GET aceita o token certo e recusa o errado',()=>{
 const ok=new URLSearchParams({'hub.mode':'subscribe','hub.verify_token':'token-teste','hub.challenge':'desafio-123'});
 assert.deepEqual(verifyWebhookSubscription(ok,'token-teste'),{ok:true,challenge:'desafio-123'});
 const wrong=new URLSearchParams({'hub.mode':'subscribe','hub.verify_token':'outro','hub.challenge':'desafio-123'});
 assert.equal(verifyWebhookSubscription(wrong,'token-teste').ok,false);
 const mode=new URLSearchParams({'hub.mode':'unsubscribe','hub.verify_token':'token-teste','hub.challenge':'x'});
 assert.equal(verifyWebhookSubscription(mode,'token-teste').ok,false);
 assert.deepEqual(handleVerification(ok,config()),{status:200,body:'desafio-123'});
 assert.equal(handleVerification(wrong,config()).status,403);
 assert.equal(handleVerification(ok,config({WHATSAPP_VERIFY_TOKEN:''})).status,503);
});

test('assinatura HMAC válida passa e inválida é recusada',async()=>{
 const body=JSON.stringify(payload({text:'SIMULAÇÃO'}));
 assert.equal(await verifySignature(body,sign(body),'segredo-teste'),true);
 assert.equal(await verifySignature(body,sign(body,'segredo-errado'),'segredo-teste'),false);
 assert.equal(await verifySignature(`${body} `,sign(body),'segredo-teste'),false);
 assert.equal(await verifySignature(body,null,'segredo-teste'),false);
 assert.equal(await verifySignature(body,'sha256=xyz','segredo-teste'),false);
 assert.equal(await verifySignature(body,sign(body),''),false);
});

test('filtro comercial aceita campanha e intenção, e ignora conversa pessoal',()=>{
 assert.equal(classifyMessage({text:'SIMULAÇÃO'}).commercial,true);
 assert.equal(classifyMessage({text:'simulacao'}).commercial,true);
 assert.equal(classifyMessage({text:'Quero saber do FIO B'}).commercial,true);
 assert.equal(classifyMessage({text:'fio b'}).commercial,true);
 assert.equal(classifyMessage({text:'Minha conta de luz veio alta, vocês fazem orçamento de energia solar?'}).commercial,true);
 assert.equal(classifyMessage({text:'preciso de limpeza de placas'}).commercial,true);
 assert.equal(classifyMessage({text:'',hasReferral:true}).commercial,true);
 assert.equal(classifyMessage({text:'',isButtonReply:true}).commercial,true);
 assert.equal(classifyMessage({text:'oi mãe, chego às 19h'}).commercial,false);
 assert.equal(classifyMessage({text:'chego aí solto, me espera'}).commercial,false); // "solto" não é a palavra-chave "sol"
 assert.equal(classifyMessage({text:'vamos marcar o futebol de domingo?'}).commercial,false);
 assert.equal(classifyMessage({text:''}).commercial,false);
 assert.equal(normalizeText('Simulação APAGÃO'),'simulacao apagao');
});

test('parse do payload extrai mensagem, referral e botão sem vazar o resto',()=>{
 const [event]=parseWebhookPayload(payload({text:'CONTA',referral:true}));
 assert.equal(event.kind,'message');assert.equal(event.text,'CONTA');assert.equal(event.hasReferral,true);
 assert.equal(event.waId,'5591900000001');assert.equal(event.profileName,'Contato Teste');
 const [button]=parseWebhookPayload(payload({button:true}));
 assert.equal(button.isButtonReply,true);
 const [image]=parseWebhookPayload(payload({type:'image',text:'minha conta de luz'}));
 assert.equal(image.text,'minha conta de luz');
 assert.deepEqual(parseWebhookPayload({}),[]);
 assert.deepEqual(parseWebhookPayload(null),[]);
});

test('extração do BANT lê nome, cidade, valor e posse sem adivinhar',()=>{
 const data=extractLeadData('Meu nome é Ana Fictícia, moro em Ananindeua, casa própria, minha conta é R$ 450,00');
 assert.equal(data.name,'Ana Fictícia');assert.equal(data.city,'Ananindeua • PA');assert.equal(data.billValue,450);assert.equal(data.homeOwnership,'propria');
 const byProfile=extractLeadData('minha conta vem 600 reais','Bruno Teste');
 assert.equal(byProfile.name,'Bruno Teste');assert.equal(byProfile.billValue,600);assert.equal(byProfile.city,undefined);
 const none=extractLeadData('obrigado!');
 assert.equal(none.billValue,undefined);assert.equal(none.city,undefined);
});

test('flag desligada registra metadados e não envia nada',async()=>{
 const db=database(),sent=[];
 const summary=await processWebhookPayload(db,config(),payload({text:'SIMULAÇÃO'}),{sendTextFn:async(waId,text)=>{sent.push({waId,text});return {ok:true};},now});
 assert.equal(summary.commercial,1);assert.equal(sent.length,0);
 assert.equal(count(db,'whatsapp_events'),1);assert.equal(count(db,'whatsapp_conversations'),0);assert.equal(count(db,'lead_intakes'),0);
 const event=db.sql.prepare('SELECT * FROM whatsapp_events').get();
 assert.equal(event.decision,'comercial_flag_desligada');
 assert.equal(event.wa_id_hash,await hashWaId('5591900000001'));
 assert.equal(JSON.stringify(event).includes('5591900000001'),false);
});

test('mensagem pessoal não responde e não grava o texto',async()=>{
 const db=database(),sent=[];
 const summary=await processWebhookPayload(db,enabledConfig(),payload({id:'wamid.teste-pessoal',text:'oi mãe, chego às 19h'}),{sendTextFn:async()=>{sent.push(1);return {ok:true};},now});
 assert.equal(summary.ignored,1);assert.equal(sent.length,0);
 assert.equal(count(db,'whatsapp_conversations'),0);assert.equal(count(db,'whatsapp_outbound'),0);
 const stored=JSON.stringify(db.sql.prepare('SELECT * FROM whatsapp_events').all());
 assert.equal(stored.includes('chego'),false);assert.equal(stored.includes('mãe'),false);
 const event=db.sql.prepare('SELECT * FROM whatsapp_events').get();
 assert.equal(event.decision,'ignorado_pessoal');
});

test('flag ligada saúda uma vez, cria o lead com os dados do BANT e deduplica',async()=>{
 const db=database(),sent=[];
 const deps={sendTextFn:async(waId,text)=>{sent.push({waId,text});return {ok:true,messageId:'wamid.saida-1'};},now};
 const first=await processWebhookPayload(db,enabledConfig(),payload({id:'wamid.teste-1',text:'SIMULAÇÃO'}),deps);
 assert.equal(first.greetingsSent,1);assert.equal(sent.length,1);
 assert.equal(sent[0].text,FIRST_REPLY_TEXT);assert.equal(sent[0].waId,'5591900000001');
 assert.equal(count(db,'lead_intakes'),0);
 const second=await processWebhookPayload(db,enabledConfig(),payload({id:'wamid.teste-2',text:'Meu nome é Ana Fictícia, moro em Ananindeua, casa própria, minha conta é R$ 450'}),deps);
 assert.equal(second.leadsCreated,1);assert.equal(sent.length,1); // saudação não repete
 assert.equal(count(db,'lead_intakes'),1);assert.equal(count(db,'solar_records'),2);
 const intake=db.sql.prepare('SELECT * FROM lead_intakes').get();
 assert.equal(intake.source,'whatsapp');assert.equal(intake.external_id,'whatsapp:whatsapp:wamid.teste-2');
 const proposal=JSON.parse(db.sql.prepare("SELECT payload FROM solar_records WHERE kind='proposal'").get().payload);
 assert.equal(proposal.client,'Ana Fictícia');assert.equal(proposal.city,'Ananindeua • PA');assert.equal(proposal.billTotal,450);
 assert.equal(proposal.leadIntake.source,'whatsapp');assert.equal(proposal.crmStage,'novo');
 const conversation=db.sql.prepare('SELECT * FROM whatsapp_conversations').get();
 assert.equal(conversation.state,'lead_criado');assert.ok(conversation.greeted_at);assert.ok(conversation.lead_id);
 assert.equal(conversation.collected_home_ownership,'propria');
 // Reenvio do mesmo webhook pela Meta: duplicado, sem novo lead nem nova saudação.
 const replay=await processWebhookPayload(db,enabledConfig(),payload({id:'wamid.teste-2',text:'Meu nome é Ana Fictícia, moro em Ananindeua, casa própria, minha conta é R$ 450'}),deps);
 assert.equal(replay.duplicates,1);assert.equal(count(db,'lead_intakes'),1);assert.equal(sent.length,1);
 // Conversa comercial aberta continua comercial mesmo sem palavra-chave.
 const follow=await processWebhookPayload(db,enabledConfig(),payload({id:'wamid.teste-3',text:'obrigado!'}),deps);
 assert.equal(follow.commercial,1);assert.equal(follow.ignored,0);
});

test('POST com assinatura inválida responde 401 e nada é processado',async()=>{
 const db=database(),sent=[];
 const body=JSON.stringify(payload({text:'SIMULAÇÃO'}));
 const bad=await handlePost(db,enabledConfig(),body,sign(body,'segredo-errado'),{sendTextFn:async()=>{sent.push(1);return {ok:true};},now});
 assert.equal(bad.status,401);assert.equal(count(db,'whatsapp_events'),0);assert.equal(sent.length,0);
 const good=await handlePost(db,enabledConfig(),body,sign(body),{sendTextFn:async()=>{sent.push(1);return {ok:true};},now});
 assert.equal(good.status,200);assert.equal(sent.length,1);
 const malformed=await handlePost(db,enabledConfig(),'não é json',sign('não é json'),{now});
 assert.equal(malformed.status,200);
});

test('envio respeita a flag e devolve erro estruturado sem lançar',async()=>{
 let calls=0;
 const fetchOk=async()=>{calls++;return {status:200,json:async()=>({messages:[{id:'wamid.saida-9'}]})};}
 const off=await sendText(config(),'5591900000001','olá',fetchOk);
 assert.deepEqual(off,{ok:false,skipped:'disabled'});assert.equal(calls,0);
 const on=await sendText(enabledConfig(),'5591900000001','olá',fetchOk);
 assert.equal(on.ok,true);assert.equal(on.messageId,'wamid.saida-9');
 const fetchError=async()=>({status:400,json:async()=>({error:{code:131047,message:'Re-engagement message'}})});
 const failed=await sendText(enabledConfig(),'5591900000001','olá',fetchError);
 assert.equal(failed.ok,false);assert.match(failed.error,/131047/);
 const fetchDown=async()=>{throw new Error('rede caiu');};
 const down=await sendText(enabledConfig(),'5591900000001','olá',fetchDown);
 assert.equal(down.ok,false);assert.match(down.error,/rede caiu/);
 const template=await sendTemplate(enabledConfig(),'5591900000001','coopsun_followup_dia1',[{type:'text',text:'Ana'}],'pt_BR',fetchOk);
 assert.equal(template.ok,true);
});

test('templates de follow-up mapeiam os dias 0/1/3/7/14 do CRM',async()=>{
 assert.deepEqual(Object.keys(FOLLOWUP_TEMPLATES).map(Number),[0,1,3,7,14]);
 assert.equal(FOLLOWUP_TEMPLATES[0].templateName,'coopsun_followup_dia0');
 assert.match(FOLLOWUP_TEMPLATES[3].crmTitle,/dia 3/);
 assert.deepEqual(followupTemplateParams(1,{nome:'Ana'}),[{type:'text',text:'Ana'}]);
 assert.equal(followupTemplateParams(0,{nome:'Ana'}),null); // dia 0 exige o link da proposta
 assert.deepEqual(followupTemplateParams(0,{nome:'Ana',linkProposta:'https://exemplo.test/p/1'}),[{type:'text',text:'Ana'},{type:'text',text:'https://exemplo.test/p/1'}]);
 assert.equal(followupTemplateParams(99,{nome:'Ana'}),null);
 const off=await sendFollowupTemplate(config(),'5591900000001',1,{nome:'Ana'});
 assert.equal(off.skipped,'disabled');
});

test('achado 4: POST sem WHATSAPP_APP_SECRET responde 503 e não processa nada',async()=>{
 const db=database(),sent=[];
 const body=JSON.stringify(payload({text:'SIMULAÇÃO'}));
 const noSecret=config({WHATSAPP_APP_SECRET:'',WHATSAPP_API_ENABLED:'true'});
 const refused=await handlePost(db,noSecret,body,sign(body),{sendTextFn:async()=>{sent.push(1);return {ok:true};},now});
 assert.equal(refused.status,503);assert.equal(refused.summary,null);
 assert.equal(count(db,'whatsapp_events'),0);assert.equal(count(db,'whatsapp_conversations'),0);
 assert.equal(count(db,'lead_intakes'),0);assert.equal(sent.length,0);
 // Com segredo e assinatura válida o caminho feliz continua, inclusive com
 // a flag desligada (só metadados, sem envio).
 const signed=await handlePost(db,config(),body,sign(body),{sendTextFn:async()=>{sent.push(1);return {ok:true};},now});
 assert.equal(signed.status,200);assert.equal(signed.summary.commercial,1);
 assert.equal(count(db,'whatsapp_events'),1);assert.equal(sent.length,0);
});
