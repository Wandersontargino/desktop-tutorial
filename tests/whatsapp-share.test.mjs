import test from 'node:test';
import assert from 'node:assert/strict';
import {COOPSUN_WHATSAPP_NUMBER,COOPSUN_WHATSAPP_URL,whatsappUrl,normalizeWaPhone,whatsappUrlFor,simulationShareText,proposalShareText} from '../lib/whatsapp-share.ts';

const simulation={billValue:613.86,consumptionKwh:409,kwp:6.1,billWithSolar:131.02,monthlySavings:482.84};
const proposal={client:'Maria da Silva',code:'CS-2026-ABC12345',kwp:6.1,modules:10,billWithSolar:131.02,monthlySavings:482.84,investment:28900};

test('link do WhatsApp da CoopSun usa o número fixo e codifica o texto',()=>{
 assert.equal(COOPSUN_WHATSAPP_NUMBER,'5591988881609');
 assert.equal(COOPSUN_WHATSAPP_URL,'https://wa.me/5591988881609');
 const url=whatsappUrl('Olá, CoopSun! Conta de R$ 613,86 — 409 kWh/mês');
 assert.ok(url.startsWith('https://wa.me/5591988881609?text='));
 // encodeURIComponent aplicado: acentos, cifrão e espaços não vão crus.
 assert.ok(!url.includes('Olá'));
 assert.ok(url.includes(encodeURIComponent('Olá, CoopSun!')));
 assert.equal(decodeURIComponent(url.split('?text=')[1]),'Olá, CoopSun! Conta de R$ 613,86 — 409 kWh/mês');
});

test('resumo da simulação traz só valores calculados, com nome e cidade quando informados',()=>{
 const text=simulationShareText({...simulation,name:'Maria da Silva',city:'Ananindeua • PA'});
 assert.match(text,/Análise Gratuita/);
 assert.match(text,/Nome: Maria da Silva/);
 assert.match(text,/Cidade: Ananindeua • PA/);
 assert.match(text,/Conta atual: R\$\s613,86/);
 assert.match(text,/Consumo: 409 kWh\/mês/);
 assert.match(text,/Sistema dimensionado: 6,1 kWp/);
 assert.match(text,/Conta estimada com solar: R\$\s131,02\/mês/);
 assert.match(text,/Economia estimada: R\$\s482,84\/mês/);
 // Nada de economia garantida: tudo é estimativa, com aviso de conferência.
 assert.match(text,/estimados/);
 assert.match(text,/a confirmar na vistoria/);
 assert.doesNotMatch(text,/garant/);
 assert.doesNotMatch(text,/certeza/);
});

test('resumo da simulação omite nome e cidade quando não informados e marca projeção parcial',()=>{
 const text=simulationShareText(simulation);
 assert.doesNotMatch(text,/Nome:/);
 assert.doesNotMatch(text,/Cidade:/);
 assert.doesNotMatch(text,/Projeção parcial/);
 assert.match(text,/Conta atual: R\$\s613,86/);
 const partial=simulationShareText({...simulation,partial:true});
 assert.match(partial,/Projeção parcial: há parcelas \(Fio B e tributos\) ainda a conferir\./);
});

test('resumo da simulação e da proposta omitem nome em branco (só espaços)',()=>{
 assert.doesNotMatch(simulationShareText({...simulation,name:'   '}),/Nome:/);
 assert.doesNotMatch(proposalShareText({...proposal,client:'   '}),/Cliente:/);
});

test('resumo da proposta traz cliente, sistema, conta, economia e investimento',()=>{
 const text=proposalShareText(proposal);
 assert.match(text,/Proposta: CS-2026-ABC12345/);
 assert.match(text,/Cliente: Maria da Silva/);
 assert.match(text,/Sistema: 6,1 kWp · 10 módulos/);
 assert.match(text,/Conta estimada com solar: R\$\s131,02\/mês/);
 assert.match(text,/Economia estimada: R\$\s482,84\/mês/);
 assert.match(text,/Investimento: R\$\s28\.900,00/);
 assert.match(text,/a confirmar na vistoria e no contrato/);
 assert.doesNotMatch(text,/garant/);
 const url=whatsappUrl(text);
 assert.equal(decodeURIComponent(url.split('?text=')[1]),text);
});

test('resumo da proposta sem cliente/código e com link público não inventa valores',()=>{
 const text=proposalShareText({kwp:3.05,modules:5,billWithSolar:210.5,monthlySavings:180.25,investment:15000,proposalUrl:'https://coopsun.exemplo/p/abc'});
 assert.doesNotMatch(text,/Cliente:/);
 assert.doesNotMatch(text,/Proposta: CS-/);
 assert.match(text,/Sistema: 3,05 kWp · 5 módulos/);
 assert.match(text,/Proposta completa: https:\/\/coopsun\.exemplo\/p\/abc/);
});

test('remetente CoopSun usa saudação da empresa, sem fingir ser o cliente',()=>{
 const text=proposalShareText({...proposal,sender:'coopsun'});
 assert.match(text,/Aqui é a CoopSun Energia Solar/);
 assert.doesNotMatch(text,/Recebi a proposta/);
 assert.match(text,/Sistema: 6,1 kWp · 10 módulos/);
});

test('telefone do cliente é normalizado para wa.me e inválido retorna null',()=>{
 assert.equal(normalizeWaPhone('(91) 98888-1609'),'5591988881609');
 assert.equal(normalizeWaPhone('91988881609'),'5591988881609');
 assert.equal(normalizeWaPhone('+55 91 98888-1609'),'5591988881609');
 assert.equal(normalizeWaPhone('5591988881609'),'5591988881609');
 assert.equal(normalizeWaPhone(''),null);
 assert.equal(normalizeWaPhone('123'),null);
 assert.equal(normalizeWaPhone('telefone a informar'),null);
 const url=whatsappUrlFor('(91) 98888-1609','Olá!');
 assert.ok(url?.startsWith('https://wa.me/5591988881609?text='));
 assert.equal(whatsappUrlFor('','Olá!'),null);
});
