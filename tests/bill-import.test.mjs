import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {parseBill} from '../lib/bill.ts';
import {DEFAULT_INPUT,calculate} from '../lib/solar.ts';
import {inputSchema} from '../lib/validation.ts';
import {buildProjectFromBill,costComparison,fullDocument,recentHistory} from '../lib/client-project.ts';
import {createClientAndProject} from '../lib/bill-import-server.ts';
const solarText=`GRUPO DE TENSAO: B SUBGRUPO: B1 TIPO DE FORNECIMENTO: TRIFASICO
CLASSIFICACAO: RESIDENCIAL PLENO
CLIENTE FICTICIO SOLAR
CPF: ***.111.11*-**
RUA DE TESTE, 1
CEP: 00000-000 - MUNICIPIO FICTICIO - PA
23/07/2026  24/08/2026  32  23/09/2026
9.999.888.777-66
08/2026  01/09/2026  R$ 860,00
Consumo (kWh)  700  1,000000  0,800000  0,00  0,00  700,00
Consumo Compensado (kWh)  1300  0,900000  0,750000  0,00  0,00  1170,00
Energia Ativa Injetada (kWh)  1300  0,900000  0,750000  0,00  0,00  -1170,00
Adicional Bandeira  0,00  0,00  20,00
Cip-Ilum Pub Pref Munic  140,00
As principais informacoes constam no Oficio 241.
C OUT/25  1800
1400
k 1900
W NOV/25  1500
h 2100
DEZ/25  1600
Saldo de creditos expirados no ciclo: 0 kWh
99999999999 Consumo ATIVO TOTAL 10.000 12.000 1,00 2.000 kWh
99999999999 Energia Injetada ATIVO TOTAL 5.000 6.300 1,00 1.300 kWh`;
const options={phone:'',email:'',city:'Cidade fictícia • PA',useHistory:true,reservePct:20,criticalMonth:true,labor:110,margin:25,year:2026,simulation:true};
const bill=()=>parseBill(solarText);
const project=()=>buildProjectFromBill(bill(),solarText,'conta-ficticia.pdf',options);
function database(){
 const sql=new DatabaseSync(':memory:');sql.exec('CREATE TABLE solar_records(id TEXT PRIMARY KEY,owner_id TEXT,kind TEXT,payload TEXT,revision INTEGER,created_at TEXT,updated_at TEXT)');
 class Statement{constructor(query){this.query=query;this.values=[];}bind(...values){this.values=values;return this;}async first(){return sql.prepare(this.query).get(...this.values)||null;}async all(){return {results:sql.prepare(this.query).all(...this.values)};}run(){return {meta:sql.prepare(this.query).run(...this.values)};}}
 return {sql,prepare:q=>new Statement(q),batch:async statements=>{sql.exec('BEGIN');try{const results=statements.map(s=>s.run());sql.exec('COMMIT');return results;}catch(e){sql.exec('ROLLBACK');throw e;}}};
}
test('conta com solar conserva consumo, compensação e cobrança, sem confundir injeção com geração',()=>{
 const b=bill();assert.equal(b.hasSolar,true);assert.equal(b.consumerUnit,'9.999.888.777-66');assert.equal(b.consumption,2000);assert.equal(b.solar.injected,1300);assert.equal(b.solar.compensated,1300);assert.equal(b.solar.billedConsumption,700);assert.equal(b.solar.compensationDebit+b.solar.injectionCredit,0);assert.equal(b.lighting,140);assert.equal(b.reconciledTotal,b.total);assert.equal(b.solar.currentBalance,null);assert.equal(b.solar.expiredCredits,0);assert.equal(b.fioB,0);assert.equal(b.dueDate,'01/09/2026');assert.equal(b.solar.meterReadings.length,2);
 assert.deepEqual(b.solar.history.map(h=>[h.period,h.gridKwh,h.injectedKwh]),[['2025-10',1800,1400],['2025-11',1900,1500],['2025-12',2100,1600]]);
});
test('projeto de ampliação usa a demanda remanescente da amostra e preserva as três leituras',()=>{
 const bills=[bill(),bill(),bill()];[300,700,1100].forEach((k,i)=>{bills[i].reference=['04/2026','06/2026','08/2026'][i];bills[i].solar.billedConsumption=k;});
 const p=buildProjectFromBill(bills[2],solarText,'tres-contas.pdf',{...options,bills}),c=calculate(p);
 assert.equal(p.projectMode,'expansion');assert.equal(p.isSimulation,true);assert.equal(p.billAnalyses.length,3);assert.equal(c.avgConsumption,700);assert.equal(p.monthlyConsumption[3],300);assert.equal(p.monthlyConsumption[7],1100);assert.equal(p.monthlyConsumption[0],700);assert.equal(p.existingGenerationMonthly,0);assert.equal(p.selfUse,0);assert.equal(inputSchema.safeParse(p).success,true);assert.ok(c.generation.every((g,i)=>g>=c.consumption[i]*1.2));
});
// Conta GD2 100% compensada (perfil numérico da fatura 10/2026 verificada
// ao vivo em 14/12/2026): consumo da rede 1015 kWh, compensada 999,28 kWh,
// injetada 944 kWh, energia ainda cobrada 0 kWh, total R$ 569,25, CIP
// R$ 142,52, Fio B R$ 288,68. Cliente fictício; só o perfil é real.
const gd2ZeroText=`GRUPO DE TENSAO: B SUBGRUPO: B1 TIPO DE FORNECIMENTO: TRIFASICO
CLASSIFICACAO: RESIDENCIAL PLENO
CLIENTE FICTICIO GD2
CPF: ***.111.11*-**
RUA DE TESTE, 1
CEP: 00000-000 - ANANINDEUA - PA
23/09/2026  24/10/2026  32  24/10/2026
9.999.888.777-66
10/2026  01/11/2026  R$ 569,25
Consumo (kWh)  0  1,326789  0,000000  0,00  0,00  0,00
Consumo Compensado (kWh)  999,28  0,935700  0,750000  0,00  0,00  935,02
Energia Ativa Injetada (kWh)  944  0,935700  0,750000  0,00  0,00  -935,02
Parc. Inj. S / Desc. - GD 2  999,28  0,288888  0,00  0,00  288,68
Adicional Bandeira  0,00  0,00  0,00
Cip-Ilum Pub Pref Munic  142,52
99999999999 Consumo ATIVO TOTAL 10.000 11.015 1,00 1.015 kWh
99999999999 Energia Injetada ATIVO TOTAL 5.000 5.944 1,00 944 kWh`;
const gd2ZeroBill=()=>{const b=parseBill(gd2ZeroText,'conta-gd2-10-2026.pdf');b.client='Cliente Fictício GD2';return b;};
test('conta GD2 100% compensada importa sem erro de validação, com base no consumo da rede',()=>{
 const b=gd2ZeroBill();
 assert.equal(b.hasSolar,true);assert.equal(b.solar.gridRegime,'GD2');assert.equal(b.consumption,1015);assert.equal(b.solar.gridConsumption,1015);assert.equal(b.solar.compensated,999.28);assert.equal(b.solar.injected,944);assert.equal(b.solar.billedConsumption,0);assert.equal(b.total,569.25);assert.equal(b.lighting,142.52);
 for(const useHistory of [true,false]){
  const p=buildProjectFromBill(b,gd2ZeroText,'conta-gd2-10-2026.pdf',{...options,useHistory,bills:[b]});
  assert.equal(p.projectMode,'expansion');assert.equal(p.consumption,1015);assert.equal(p.billConsumption,1015);assert.equal(p.monthlyConsumption[9],1015);assert.equal(calculate(p).avgConsumption,1015);
  assert.equal(inputSchema.safeParse(p).success,true);
 }
});
test('mês 100% compensado numa amostra com remanescente mantém o zero daquele mês',()=>{
 const bills=[bill(),bill(),bill()];[0,700,1100].forEach((k,i)=>{bills[i].reference=['04/2026','06/2026','08/2026'][i];bills[i].solar.billedConsumption=k;});
 const p=buildProjectFromBill(bills[2],solarText,'tres-contas.pdf',{...options,bills});
 assert.equal(calculate(p).avgConsumption,600);assert.equal(p.monthlyConsumption[3],0);assert.equal(p.monthlyConsumption[5],700);assert.equal(p.monthlyConsumption[7],1100);assert.equal(inputSchema.safeParse(p).success,true);
});
// Conta GD2 com consumo da rede zero (medidor 10.000 -> 10.000, 0 kWh),
// remanescente zero e 999,28 kWh compensados — mesma estrutura da GD2
// 10/2026, só o medidor zerado. O parse devolve consumption 999,28
// (remanescente 0 + compensada) e gridConsumption 0.
const gd2ZeroGridText=gd2ZeroText.replace('99999999999 Consumo ATIVO TOTAL 10.000 11.015 1,00 1.015 kWh','99999999999 Consumo ATIVO TOTAL 10.000 10.000 1,00 0 kWh');
const gd2ZeroGridBill=()=>{const b=parseBill(gd2ZeroGridText,'conta-gd2-rede-zero.pdf');b.client='Cliente Fictício GD2';return b;};
// Conta sem nenhum movimento de energia: rede 0, compensada 0, injetada 0,
// cobrada 0 — só CIP no total.
const gd2AllZeroText=gd2ZeroGridText.replace('Consumo Compensado (kWh)  999,28  0,935700  0,750000  0,00  0,00  935,02','Consumo Compensado (kWh)  0  0,935700  0,750000  0,00  0,00  0,00').replace('Energia Ativa Injetada (kWh)  944  0,935700  0,750000  0,00  0,00  -935,02','Energia Ativa Injetada (kWh)  0  0,935700  0,750000  0,00  0,00  0,00').replace('Parc. Inj. S / Desc. - GD 2  999,28  0,288888  0,00  0,00  288,68','Parc. Inj. S / Desc. - GD 2  0  0,288888  0,00  0,00  0,00').replace('10/2026  01/11/2026  R$ 569,25','10/2026  01/11/2026  R$ 142,52').replace('99999999999 Energia Injetada ATIVO TOTAL 5.000 5.944 1,00 944 kWh','99999999999 Energia Injetada ATIVO TOTAL 5.000 5.000 1,00 0 kWh');
const gd2AllZeroBill=()=>{const b=parseBill(gd2AllZeroText,'conta-gd2-tudo-zero.pdf');b.client='Cliente Fictício GD2';return b;};
test('rede zero em toda a amostra não deixa passar base zero',()=>{
 // (1) Conta parseada sem nenhum consumo: a importação é rejeitada na
 // guarda do consumo, antes de existir qualquer projeto com base zero.
 const z=gd2AllZeroBill();assert.equal(z.consumption,0);assert.equal(z.solar.gridConsumption,0);assert.equal(z.solar.billedConsumption,0);assert.equal(z.solar.compensated,0);
 assert.throws(()=>buildProjectFromBill(z,gd2AllZeroText,'conta-gd2-tudo-zero.pdf',{...options,bills:[z]}),/consumo/);
 // (2) Defesa em profundidade na validação (lib/validation.ts,
 // consumption >= 1): conta principal com consumo, mas amostra toda
 // zero-rede — o projeto nasce com consumo 0 e o schema rejeita.
 const p=buildProjectFromBill(gd2ZeroBill(),gd2ZeroText,'conta-gd2-10-2026.pdf',{...options,bills:[gd2AllZeroBill(),gd2AllZeroBill(),gd2AllZeroBill()]});
 assert.equal(p.consumption,0);assert.ok(p.monthlyConsumption.every(m=>m===0));
 const v=inputSchema.safeParse(p);assert.equal(v.success,false);assert.ok(v.error.issues.some(i=>i.path[0]==='consumption'));
 // (3) Rede zero COM compensação mantida não é base zero: o parse devolve
 // consumption 999,28 (remanescente 0 + compensada, demanda observada) e
 // gridOf recai sobre ele — a base é a demanda observada, não zero.
 const zg=gd2ZeroGridBill();assert.equal(zg.solar.gridConsumption,0);assert.equal(zg.solar.billedConsumption,0);assert.equal(zg.consumption,999.28);
 const pz=buildProjectFromBill(zg,gd2ZeroGridText,'conta-gd2-rede-zero.pdf',{...options,bills:[zg]});
 assert.ok(Math.abs(pz.consumption-999.28)<1e-9);assert.ok(Math.abs(calculate(pz).avgConsumption-999.28)<1e-9);assert.equal(inputSchema.safeParse(pz).success,true);
});
test('amostra multi-fatura toda 100% compensada usa a média do consumo da rede',()=>{
 const bills=[gd2ZeroBill(),gd2ZeroBill(),gd2ZeroBill()];[900,1015,1100].forEach((grid,i)=>{bills[i].reference=['08/2026','09/2026','10/2026'][i];bills[i].consumption=grid;bills[i].solar.gridConsumption=grid;});
 const p=buildProjectFromBill(bills[2],gd2ZeroText,'tres-gd2.pdf',{...options,bills});
 assert.equal(p.projectMode,'expansion');assert.equal(p.consumption,1005);assert.equal(p.billConsumption,1100);assert.equal(p.monthlyConsumption[7],900);assert.equal(p.monthlyConsumption[8],1015);assert.equal(p.monthlyConsumption[9],1100);assert.equal(calculate(p).avgConsumption,1005);assert.equal(inputSchema.safeParse(p).success,true);
 const noHistory=buildProjectFromBill(bills[2],gd2ZeroText,'tres-gd2.pdf',{...options,useHistory:false,bills});
 assert.equal(noHistory.consumption,1100);assert.equal(calculate(noHistory).avgConsumption,1100);assert.equal(inputSchema.safeParse(noHistory).success,true);
});
test('novo projeto não herda dados de outro cliente e exige dados reais mínimos',()=>{
 const p=project();assert.equal(p.clientId,'');assert.equal(p.loads.length,0);assert.equal(p.costsConfirmed,false);assert.equal(p.tariffConfirmed,false);assert.equal(p.hspConfirmed,false);assert.throws(()=>buildProjectFromBill({...bill(),consumption:0},'', '',options),/consumo/);assert.throws(()=>buildProjectFromBill({...bill(),client:''},'', '',options),/titular/);assert.equal(fullDocument('***.111.11*-**'),'');
 assert.deepEqual(recentHistory({...bill(),history:[{period:'2026-01',kwh:100}]}),[]);
});
test('comparação separa manutenção e parcelas e sinaliza Fio B ausente',()=>{
 const p=project(),x=costComparison(p);
 assert.equal(x.pendingFio,true);assert.equal(x.lighting,140);assert.equal(x.otherFixed,20);assert.ok(Math.abs(x.totalCash-x.averageAfter-x.maintenance)<1e-8);assert.ok(Math.abs(x.totalFinanced-x.totalCash-x.installment)<1e-8);assert.equal(costComparison({...p,fioB:.25}).pendingFio,false);assert.ok(calculate(p).warnings.some(w=>w.includes('limite superior')));
});
test('importação grava cliente e projeto atomicamente, confirma vínculo e evita repetição',async()=>{
 const db=database(),id=crypto.randomUUID();const first=await createClientAndProject(db,'owner-a',id,project()),again=await createClientAndProject(db,'owner-a',id,project());
 assert.equal(first.client.kind,'client');assert.equal(first.proposal.data.clientId,first.client.id);assert.equal(first.proposal.data.status,'Rascunho');assert.equal(first.reusedClient,false);assert.equal(again.replayed,true);assert.equal(first.proposal.id,again.proposal.id);assert.equal(db.sql.prepare('SELECT COUNT(*) AS n FROM solar_records').get().n,2);
});
test('nova conta da mesma unidade reutiliza o perfil sem sobrescrever o contato',async()=>{
 const db=database(),p=project();p.phone='Contato original';const first=await createClientAndProject(db,'owner-a',crypto.randomUUID(),p);const second=await createClientAndProject(db,'owner-a',crypto.randomUUID(),{...project(),phone:'Outro contato'});
 assert.equal(first.client.id,second.client.id);assert.equal(second.client.data.phone,'Contato original');assert.equal(second.reusedClient,true);assert.equal(db.sql.prepare('SELECT COUNT(*) AS n FROM solar_records').get().n,3);
});
test('mesma unidade em contas de usuários diferentes não expõe nem reutiliza dados',async()=>{
 const db=database();const a=await createClientAndProject(db,'owner-a',crypto.randomUUID(),project()),b=await createClientAndProject(db,'owner-b',crypto.randomUUID(),project());assert.notEqual(a.client.id,b.client.id);assert.notEqual(a.proposal.id,b.proposal.id);
});
test('conflito de CPF/CNPJ da unidade e leitura não conferida são rejeitados',async()=>{
 const db=database(),p={...project(),document:'111.111.111-11'};await createClientAndProject(db,'owner-a',crypto.randomUUID(),p);
 await assert.rejects(createClientAndProject(db,'owner-a',crypto.randomUUID(),{...p,document:'222.222.222-22'}),/outro CPF/);assert.equal(db.sql.prepare('SELECT COUNT(*) AS n FROM solar_records').get().n,2);
 await assert.rejects(createClientAndProject(db,'owner-a',crypto.randomUUID(),{...p,billReviewed:false}),/leitura/);
});
test('falha na gravação do projeto desfaz o perfil novo',async()=>{
 const db=database();db.sql.exec("CREATE TRIGGER reject_proposal BEFORE INSERT ON solar_records WHEN NEW.kind='proposal' BEGIN SELECT RAISE(ABORT,'failure'); END");
 await assert.rejects(createClientAndProject(db,'owner-a',crypto.randomUUID(),project()),/failure/);assert.equal(db.sql.prepare('SELECT COUNT(*) AS n FROM solar_records').get().n,0);
});

// --- Reprodução do defeito 14/12/2026: perfil duplicado da Gizele ---
// O perfil original ("Simulação", última fatura 08/2025, 3 projetos) foi
// criado pela importação da fatura 07/2025 e guarda as chaves de matching
// vazias (CPF mascarado na conta Equatorial -> identityDocument ''; UC não
// registrada -> consumerUnits []). A importação GD2 10/2026 traz o mesmo
// nome, UC na leitura e CPF mascarado — e, sem fallback por nome, o servidor
// cria um segundo perfil. Estes testes FALHAM antes da correção e PASSAM
// depois. Nomes fictícios fora do par nome/UC; só o perfil é real.
function seedLegacyProfile(db,overrides={}){
 const profile={name:'GIZELE LIMA TORRES',document:'',identityDocument:'',phone:'',email:'',city:'Ananindeua • PA',address:'',consumerUnits:[],distributor:'Equatorial Pará',classification:'Residencial pleno',lastBillReference:'08/2025',lastBillTotal:1813.35,recurringBillTotal:1813.35,lastConsumption:1262,averageConsumption:1262,peakConsumption:1262,sourceFileName:'conta-08-2025.pdf',source:'bill',...overrides};
 const id='client_legacy_gizele',now=new Date().toISOString();
 db.sql.prepare("INSERT INTO solar_records (id,owner_id,kind,payload,revision,created_at,updated_at) VALUES (?,?,?,?,1,?,?)").run(id,'owner-a','client',JSON.stringify(profile),now,now);
 return id;
}
const gd2AsGizele=()=>{const p=buildProjectFromBill(gd2ZeroBill(),gd2ZeroText,'conta-gd2-10-2026.pdf',{...options,bills:[gd2ZeroBill()]});p.client='GIZELE LIMA TORRES';return p;};
test('DEFECTO: importação GD2 reutiliza o perfil legado sem UC/CPF pelo nome',async()=>{
 const db=database(),legacyId=seedLegacyProfile(db);
 const result=await createClientAndProject(db,'owner-a',crypto.randomUUID(),gd2AsGizele());
 assert.equal(result.reusedClient,true);assert.equal(result.client.id,legacyId);
 assert.equal(db.sql.prepare("SELECT COUNT(*) AS n FROM solar_records WHERE kind='client'").get().n,1);
 assert.deepEqual(result.client.data.consumerUnits,['999988877766']);
 assert.equal(result.client.data.lastBillReference,'10/2026');assert.equal(result.client.data.lastBillTotal,569.25);assert.equal(result.client.data.lastConsumption,1015);
 assert.equal(result.proposal.data.clientId,legacyId);assert.equal(result.proposal.data.status,'Rascunho');
});
test('DEFECTO: importação com UC vazia reutiliza pelo nome quando o perfil tem UC',async()=>{
 const db=database(),legacyId=seedLegacyProfile(db,{consumerUnits:['999988877766']});
 const p=gd2AsGizele();p.consumerUnit='';
 const result=await createClientAndProject(db,'owner-a',crypto.randomUUID(),p);
 assert.equal(result.reusedClient,true);assert.equal(result.client.id,legacyId);
 assert.deepEqual(result.client.data.consumerUnits,['999988877766']);
 assert.equal(result.client.data.lastBillReference,'10/2026');
});
test('nome igual em dois perfis bloqueia a importação sem criar nada',async()=>{
 const db=database();seedLegacyProfile(db);
 // Segundo perfil com o mesmo nome (id distinto) — inserção direta:
 db.sql.prepare("INSERT INTO solar_records (id,owner_id,kind,payload,revision,created_at,updated_at) VALUES ('client_homonimo','owner-a','client',?,1,?,?)").run(JSON.stringify({name:'Gizele Lima Torres',document:'',identityDocument:'',phone:'',email:'',city:'',address:'',consumerUnits:[],distributor:'',classification:'',lastBillReference:'',lastBillTotal:0,recurringBillTotal:0,lastConsumption:0,averageConsumption:0,peakConsumption:0,sourceFileName:'',source:'manual'}),new Date().toISOString(),new Date().toISOString());
 await assert.rejects(createClientAndProject(db,'owner-a',crypto.randomUUID(),gd2AsGizele()),/mesmo nome/);
 assert.equal(db.sql.prepare('SELECT COUNT(*) AS n FROM solar_records').get().n,2);
});
test('nome igual com CPF completo divergente bloqueia a importação',async()=>{
 const db=database();seedLegacyProfile(db,{identityDocument:'11111111111',document:'111.111.111-11'});
 const p=gd2AsGizele();p.document='222.222.222-22';
 await assert.rejects(createClientAndProject(db,'owner-a',crypto.randomUUID(),p),/diverge/);
 assert.equal(db.sql.prepare('SELECT COUNT(*) AS n FROM solar_records').get().n,1);
});
test('nome igual com UC divergente bloqueia a importação',async()=>{
 const db=database();seedLegacyProfile(db,{consumerUnits:['11111111111']});
 await assert.rejects(createClientAndProject(db,'owner-a',crypto.randomUUID(),gd2AsGizele()),/diverge/);
 assert.equal(db.sql.prepare('SELECT COUNT(*) AS n FROM solar_records').get().n,1);
});
test('reutilização não regride a última fatura quando a conta importada é mais antiga',async()=>{
 const db=database(),legacyId=seedLegacyProfile(db,{lastBillReference:'10/2026',lastBillTotal:569.25,lastConsumption:1015});
 const p=project();p.client='GIZELE LIMA TORRES';
 const result=await createClientAndProject(db,'owner-a',crypto.randomUUID(),p);
 assert.equal(result.reusedClient,true);assert.equal(result.client.id,legacyId);
 assert.equal(result.client.data.lastBillReference,'10/2026');assert.equal(result.client.data.lastBillTotal,569.25);
});
test('perfil novo só quando não há correspondente por UC, documento ou nome',async()=>{
 const db=database();seedLegacyProfile(db);
 const p=project();p.client='CLIENTE NOVO DISTINTO';p.consumerUnit='1.111.222.333-44';p.document='333.333.333-33';
 const result=await createClientAndProject(db,'owner-a',crypto.randomUUID(),p);
 assert.equal(result.reusedClient,false);assert.notEqual(result.client.id,'client_legacy_gizele');
 assert.equal(db.sql.prepare("SELECT COUNT(*) AS n FROM solar_records WHERE kind='client'").get().n,2);
});
test('reutilização preenche o CPF completo quando o perfil legado não o tinha',async()=>{
 const db=database(),legacyId=seedLegacyProfile(db);
 const p=gd2AsGizele();p.document='123.456.789-09';
 const result=await createClientAndProject(db,'owner-a',crypto.randomUUID(),p);
 assert.equal(result.reusedClient,true);assert.equal(result.client.id,legacyId);
 assert.equal(result.client.data.identityDocument,'12345678909');assert.equal(result.client.data.document,'123.456.789-09');
});
