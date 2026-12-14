// Glossário da Escola CoopSun — termos e siglas em tom de pergunta.
// Regras: cada entrada verificada em fonte oficial (docs/glossario-escola-fontes.md);
// nunca inventar definição, número ou regra; só números reais e anonimizados
// já verificados; "FUB" não é um termo (é a transcrição por voz de "Fio B").
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GLOSSARY_ENTRIES, GLOSSARY_INTRO_QUESTIONS, BILL_FOUR_PARTS, glossaryByCategory} from '../lib/glossary.ts';

const textOf = (e) => [e.term, e.fullName, e.question, e.answer, e.formula ?? '', e.whereOnBill ?? '', e.example, e.source].join(' ');

test('glossário: 58 entradas, ids únicos, todos os campos preenchidos', () => {
 assert.equal(GLOSSARY_ENTRIES.length, 58);
 assert.equal(new Set(GLOSSARY_ENTRIES.map((e) => e.id)).size, 58);
 for (const e of GLOSSARY_ENTRIES) {
  assert.ok(e.term.length > 0 && e.fullName.length > 0, e.id);
  assert.ok(e.question.endsWith('?'), `${e.id}: pergunta termina com "?"`);
  assert.ok(e.answer.length > 40, `${e.id}: resposta em linguagem simples`);
  assert.ok(e.example.length > 10, `${e.id}: exemplo curto`);
  assert.ok(e.source.length > 5, `${e.id}: fonte registrada`);
  assert.ok(e.category === 'conta' || e.category === 'solar', e.id);
  assert.ok(e.whereOnBill === null || typeof e.whereOnBill === 'string', e.id);
 }
 assert.equal(glossaryByCategory('conta').length, 18);
 assert.equal(glossaryByCategory('solar').length, 40);
 assert.equal(BILL_FOUR_PARTS.length, 4);
 assert.deepEqual(BILL_FOUR_PARTS.map((b) => b.part), [
  'Energia (TE)',
  'Uso da rede (TUSD)',
  'Tributos (ICMS, PIS e COFINS)',
  'Iluminação pública (CIP)',
 ]);
});

test('glossário: nenhuma afirmação proibida e nenhum dado pessoal', () => {
 for (const e of GLOSSARY_ENTRIES) {
  const text = textOf(e);
  assert.equal(/52,4%|1,72|economia garantida|prometemos/i.test(text), false, `${e.id}: afirmação proibida`);
  assert.equal(/Vasco|Gizele|CPF|CNPJ/i.test(text), false, `${e.id}: dado pessoal ou identificador`);
  // "UC" e "EMUC" são siglas do setor e podem aparecer; o que nunca pode
  // aparecer é o número de uma unidade consumidora (identificador pessoal).
  assert.equal(/UC\s*\d/i.test(text), false, `${e.id}: número de UC nunca aparece`);
  assert.equal(/PASEP/i.test(text), false, `${e.id}: PASEP removido do glossário em 14/12/2026`);
 }
 assert.equal(GLOSSARY_INTRO_QUESTIONS.includes('PASEP'), false, 'PASEP fora da introdução do glossário');
 assert.equal(GLOSSARY_ENTRIES.some((e) => e.term === 'FUB' || e.id === 'fub'), false, '"FUB" não é um termo do glossário — é a transcrição de "Fio B"');
});

test('glossário: entrada UC existe e explica o termo sem nenhum número de UC', () => {
 const uc = GLOSSARY_ENTRIES.find((e) => e.id === 'uc');
 assert.ok(uc, 'entrada UC existe');
 assert.equal(uc?.category, 'conta', 'UC é termo de conta');
 assert.ok(uc?.question.startsWith('Você sabe o que é UC?'), 'pergunta da UC em tom de conversa');
 assert.equal(/UC\s*\d/.test(textOf(uc)), false, 'nenhum número de UC na entrada');
});

test('glossário: Fio B com o cálculo e o exemplo real verificado', () => {
 const fioB = GLOSSARY_ENTRIES.find((e) => e.id === 'fio-b');
 assert.ok(fioB, 'entrada Fio B existe');
 assert.ok(fioB.formula?.includes('energia compensada'), 'fórmula cita a energia compensada');
 assert.ok(fioB.formula?.includes('percentual do ano'), 'fórmula cita o percentual do ano');
 assert.ok(fioB.formula?.includes('valor unitário do Fio B'), 'fórmula cita o valor unitário');
 assert.ok(fioB.example.includes('999,28'), 'exemplo com os kWh compensados reais');
 assert.ok(fioB.example.includes('288,68'), 'exemplo com o Fio B real');
 assert.ok(fioB.example.includes('60%'), 'exemplo com o percentual de 2026');
 // Aritmética do exemplo: 999,28 kWh × R$ 0,48147/kWh × 60% ≈ R$ 288,68.
 const calc = 999.28 * 0.48147 * 0.6;
 assert.ok(Math.abs(calc - 288.68) < 0.02, `fórmula do exemplo confere: ${calc.toFixed(2)} ≈ 288,68`);
 assert.ok(fioB.answer.includes('60% em 2026') && fioB.answer.includes('75% em 2027') && fioB.answer.includes('90% em 2028'));
});

test('glossário: PIS é dos trabalhadores de empresas privadas (Caixa)', () => {
 const pis = GLOSSARY_ENTRIES.find((e) => e.id === 'pis');
 assert.ok(pis, 'entrada PIS existe');
 assert.ok(pis?.answer.includes('Caixa'), 'PIS é pago pela Caixa');
});

test('glossário: perguntas em tom de conversa com a pessoa', () => {
 assert.ok(GLOSSARY_INTRO_QUESTIONS.includes('Você sabe o que é CIP?'));
 assert.ok(GLOSSARY_INTRO_QUESTIONS.includes('GD II?'));
 for (const e of GLOSSARY_ENTRIES) {
  assert.match(e.question, /^Você sabe/, `${e.id}: pergunta em tom de conversa`);
 }
});

test('estudo: identidade Escola CoopSun e seção do glossário na página', () => {
 const page = readFileSync(new URL('../app/estudo/page.tsx', import.meta.url), 'utf8');
 assert.ok(page.includes('Escola CoopSun'), 'página com a identidade Escola CoopSun');
 assert.ok(page.includes('id="glossario"'), 'seção do glossário com id');
 assert.ok(page.includes('GLOSSARY_ENTRIES') || page.includes('glossaryByCategory'), 'página renderiza o glossário');
 assert.ok(page.includes('BILL_FOUR_PARTS'), 'página mostra "A sua conta tem 4 partes"');
 assert.ok(page.includes('PortalGated'), 'glossário atrás do mesmo portão de cadastro');
 const home = readFileSync(new URL('../app/page.tsx', import.meta.url), 'utf8');
 assert.ok(home.includes('Escola CoopSun'), 'home apresenta a Escola CoopSun');
 const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
 assert.ok(css.includes('.bill-line'), 'CSS da linha da conta existe');
 assert.ok(css.includes('.glossary-formula'), 'CSS da fórmula existe');
});
