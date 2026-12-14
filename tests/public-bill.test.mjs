// Ferramenta pública "Enviar a conta de luz" — extração + 3 reconciliações.
// Conta SINTÉTICA (fictícia), gerada para o teste — NUNCA usar a conta real
// de um cliente para testar.
import test from 'node:test';
import assert from 'node:assert/strict';
import {parseBill} from '../lib/bill.ts';
import {extractPublicBill,reconcilePublicBill,billConfirmationText,billToSimulationInput} from '../lib/public-bill.ts';

const syntheticBill=`GRUPO DE TENSAO: B SUBGRUPO: B1 TIPO DE FORNECIMENTO: MONOFASICO
CLASSIFICACAO: RESIDENCIAL PLENO
EQUATORIAL PARA DISTRIBUIDORA DE ENERGIA S.A.
CLIENTE FICTICIO SEM SOLAR
CPF: ***.111.11*-**
RUA DE TESTE, 1
CEP: 00000-000 - ANANINDEUA - PA
23/09/2026  24/10/2026  32  24/10/2026
9.999.888.777-66
10/2026  01/11/2026  R$ 2.168,39
Consumo (kWh)  1500  1,326789  0,000000  0,00  0,00  1990,18
Adicional Bandeira  0,00  0,00  0,00
Cip-Ilum Pub Pref Munic  178,21
NOV/25  1200
DEZ/25  1300
JAN/26  1100
FEV/26  1250
MAR/26  1400
ABR/26  1350
MAI/26  1450
JUN/26  1500
JUL/26  1550
AGO/26  1480
SET/26  1520
OUT/26  1500
99999999999 Consumo ATIVO TOTAL 10.000 11.500 1,00 1.500 kWh`;

test('conta sintética sem solar: extração traz só os campos permitidos e as 3 reconciliações passam',()=>{
 const b=parseBill(syntheticBill,'conta-sintetica-10-2026.pdf');
 const r=extractPublicBill(b);
 assert.equal(r.ok,true);
 if(!r.ok)return;
 const e=r.extraction;
 assert.equal(e.consumptionKwh,1500);
 assert.equal(e.unitTariff,1.326789);
 assert.equal(e.energyValue,1990.18);
 assert.equal(e.lighting,178.21);
 assert.equal(e.flag,0);
 assert.equal(e.total,2168.39);
 assert.equal(e.reference,'10/2026');
 assert.equal(e.phase,30);
 assert.equal(e.distributor,'Equatorial Pará');
 assert.match(e.classification,/residencial/i);
 assert.equal(e.history.length,12);
 assert.equal(e.averageConsumptionKwh,1383.33);
 // Privacidade: nenhum identificador chega à extração.
 assert.deepEqual(Object.keys(e).sort(),['averageConsumptionKwh','classification','consumptionKwh','distributor','energyValue','flag','history','itemsTotal','lighting','phase','reference','total','unitTariff']);
 const rec=reconcilePublicBill(e);
 assert.equal(rec.passed,true);
 assert.deepEqual(rec.checks.map(c=>c.status),['ok','ok','ok']);
 assert.match(billConfirmationText(e),/consumo de 1500 kWh, conta de R\$ 2168\.39, referência 10\/2026, média de 1383\.33 kWh/);
 assert.deepEqual(billToSimulationInput(e),{billValue:2168.39,consumptionKwh:1500});
});

test('total adulterado: reconciliação (2) falha e a ferramenta não prossegue',()=>{
 const tampered=syntheticBill.replace('R$ 2.168,39','R$ 2.200,00');
 const r=extractPublicBill(parseBill(tampered,'conta-sintetica-10-2026.pdf'));
 assert.equal(r.ok,true);
 if(!r.ok)return;
 const rec=reconcilePublicBill(r.extraction);
 assert.equal(rec.passed,false);
 assert.equal(rec.checks.find(c=>c.id==='total')?.status,'falha');
 assert.equal(rec.checks.find(c=>c.id==='energia')?.status,'ok');
});

test('valor da energia adulterado: reconciliação (1) falha',()=>{
 const tampered=syntheticBill.replace('0,00  0,00  1990,18','0,00  0,00  1900,00');
 const r=extractPublicBill(parseBill(tampered,'conta-sintetica-10-2026.pdf'));
 assert.equal(r.ok,true);
 if(!r.ok)return;
 const rec=reconcilePublicBill(r.extraction);
 assert.equal(rec.passed,false);
 assert.equal(rec.checks.find(c=>c.id==='energia')?.status,'falha');
});

test('último mês do histórico diferente do consumo: reconciliação (3) falha',()=>{
 const tampered=syntheticBill.replace('OUT/26  1500','OUT/26  1400');
 const r=extractPublicBill(parseBill(tampered,'conta-sintetica-10-2026.pdf'));
 assert.equal(r.ok,true);
 if(!r.ok)return;
 const rec=reconcilePublicBill(r.extraction);
 assert.equal(rec.passed,false);
 assert.equal(rec.checks.find(c=>c.id==='historico')?.status,'falha');
});

test('sem histórico de 12 meses: reconciliação (3) é dispensada, as outras passam',()=>{
 const noHistory=syntheticBill.split('\n').filter(l=>!/^(NOV|DEZ|JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT)\/\d{2}/.test(l)).join('\n');
 const r=extractPublicBill(parseBill(noHistory,'conta-sintetica-10-2026.pdf'));
 assert.equal(r.ok,true);
 if(!r.ok)return;
 const rec=reconcilePublicBill(r.extraction);
 assert.equal(rec.passed,true);
 assert.equal(rec.checks.find(c=>c.id==='historico')?.status,'nao-aplicavel');
 assert.equal(r.extraction.averageConsumptionKwh,null);
});

test('conta com solar: extração recusada com orientação (não adivinhar a base)',()=>{
 const solar=`GRUPO DE TENSAO: B SUBGRUPO: B1 TIPO DE FORNECIMENTO: TRIFASICO
CLASSIFICACAO: RESIDENCIAL PLENO
10/2026  01/11/2026  R$ 569,25
Consumo (kWh)  0  1,326789  0,000000  0,00  0,00  0,00
Consumo Compensado (kWh)  999,28  0,935700  0,750000  0,00  0,00  935,02
Energia Ativa Injetada (kWh)  944  0,935700  0,750000  0,00  0,00  -935,02
Cip-Ilum Pub Pref Munic  142,52
99999999999 Consumo ATIVO TOTAL 10.000 11.015 1,00 1.015 kWh
99999999999 Energia Injetada ATIVO TOTAL 5.000 5.944 1,00 944 kWh`;
 const r=extractPublicBill(parseBill(solar,'conta-solar-10-2026.pdf'));
 assert.equal(r.ok,false);
 if(r.ok)return;
 assert.equal(r.reason,'solar');
 assert.match(r.detail,/antes do solar/);
});

test('texto ilegível: extração recusada sem inventar número',()=>{
 const r=extractPublicBill(parseBill('foto cortada sem texto legível','conta-ilegivel.jpg'));
 assert.equal(r.ok,false);
 if(r.ok)return;
 assert.equal(r.reason,'missing');
 assert.match(r.detail,/foto mais nítida/);
});
