// Atendimento virtual — motor de regras (sem LLM): validações, filtro de
// intenção/B2B, respostas de texto livre e resumo. Nomes e telefones
// fictícios, marcados como teste.
import test from 'node:test';
import assert from 'node:assert/strict';
import {BOT_TEXTS,validateName,validateCity,validateBill,freeTextReply,partnerShareText,serviceShareText,chatSimulation,chatSimulationShareText} from '../lib/virtual-attendant.ts';

test('validação do nome: aceita nome simples, recusa curto e CPF/CNPJ',()=>{
 assert.equal(validateName('Maria').ok,true);
 assert.equal(validateName('A').ok,false);
 assert.equal(validateName('123.456.789-09').ok,false);
 assert.equal(validateName('12.345.678/0001-90').ok,false);
 assert.equal(validateName('').ok,false);
});

test('validação da cidade e do valor da conta (R$ 30 a R$ 50.000)',()=>{
 assert.equal(validateCity('Ananindeua').ok,true);
 assert.equal(validateCity('').ok,false);
 assert.deepEqual(validateBill('613,86'),{ok:true,value:613.86});
 assert.deepEqual(validateBill('2.168,39'),{ok:true,value:2168.39});
 assert.equal(validateBill('29,99').ok,false);
 assert.equal(validateBill('50001').ok,false);
 assert.equal(validateBill('abc').ok,false);
});

test('nenhuma fala do bot promete preço, desconto, prazo ou economia garantida',()=>{
 // O bot pode MENCIONAR preço/desconto/prazo para recusar a promessa
 // ("Não prometo desconto por aqui") — o que é proibido é PROMETER: valor
 // fechado, percentual de desconto, prazo em dias ou economia garantida.
 const forbidden=/garant|economia garantida|preço fechado|desconto de \d|% de desconto|prazo de \d|em \d+ dias|te dou|vou te dar/i;
 for(const [key,text] of Object.entries(BOT_TEXTS)){
  assert.equal(forbidden.test(text),false,`BOT_TEXTS.${key} contém promessa`);
 }
 assert.match(BOT_TEXTS.greeting,/Muse/);
});

test('texto livre: Fio B e Hora Certa respondem com o link do estudo; preço/desconto/prazo não prometem nada',()=>{
 const fioB=freeTextReply('o que é fio b?');
 assert.ok(fioB&&fioB.reply.includes('60%')&&fioB.studyAnchor==='fio-b');
 const hora=freeTextReply('e a hora certa?');
 assert.ok(hora&&hora.reply.includes('11/12/2026')&&hora.studyAnchor==='hora-certa');
 assert.match(freeTextReply('quanto custa a instalação?')?.reply||'',/não informo preço/);
 assert.match(freeTextReply('tem desconto?')?.reply||'',/Não prometo desconto/);
 assert.match(freeTextReply('qual o prazo?')?.reply||'',/não|confirmação/);
 assert.equal(freeTextReply('qual é a cor do céu?'),null);
});

test('caminho B2B: mensagem de parceiro sem simulação nem cotação gratuita',()=>{
 const text=partnerShareText('Parceiro Fictício');
 assert.match(text,/Trabalho com energia solar/);
 assert.match(text,/parceria/);
 assert.equal(/simula|cotação gratuita|kWp/i.test(text),false);
 assert.match(partnerShareText(),/Olá, CoopSun!/);
});

test('pedido de limpeza: texto de serviço com os dados coletados',()=>{
 const text=serviceShareText({name:'Cliente Fictício',city:'Ananindeua',billValue:613.86,interest:'limpeza',ownership:'proprio'});
 assert.match(text,/limpeza de placas/);
 assert.match(text,/Ananindeua/);
 assert.match(text,/R\$ 613,86/);
});

test('resumo de simulação do chat: os mesmos números do simulador público',()=>{
 const sim=chatSimulation({billValue:600,city:'Ananindeua'});
 assert.equal(sim.consumptionKwh,399);
 assert.equal(sim.billValue,600);
 assert.ok(sim.monthlySavings>0);
 const share=chatSimulationShareText({name:'Cliente Fictício',city:'Ananindeua',billValue:600},sim);
 assert.match(share,/Cliente Fictício/);
 assert.match(share,/600/);
});
