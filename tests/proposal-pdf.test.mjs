import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_INPUT} from '../lib/solar.ts';
import {publicProposalData} from '../lib/proposal-share.ts';
import {generateProposalPdf, DIDACTIC_NOTE} from '../lib/pdf/proposal-pdf.ts';

// Fixture 100% fictícia (nenhum dado real): caso público da KB 26 —
// 409 kWh em Ananindeua, 8 módulos (4,88 kWp): conta R$ 613,86 -> restante
// R$ 131,02 (Fio B R$ 61,10 + tributos SCEE R$ 33,47 + CIP média R$ 36,45),
// economia R$ 482,83/mês. Os números vêm dos motores da plataforma; o teste
// só confere que o PDF apresenta os mesmos valores da página pública.
const TEST_TOKEN = '0123456789abcdef'.repeat(4);
const testInput = (over = {}) => ({
  ...DEFAULT_INPUT,
  client: 'Cliente de Teste (fictício)',
  city: 'Ananindeua • PA',
  consumption: 409,
  manualModules: 8,
  supplier: 'Fornecedor Interno de Teste',
  document: '000.000.000-00',
  phone: '(91) 90000-0000',
  ...over,
});
const normalize = s => s.replace(/\s+/g, ' ').trim();

async function extractText(bytes) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({data: bytes}).promise;
  let text = '';
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    text += content.items.map(item => item.str).join(' ') + '\n';
  }
  return {pages: doc.numPages, text: normalize(text)};
}

test('PDF da proposta: estrutura válida, 1-2 páginas A4 e números do caso público', async () => {
  const bytes = await generateProposalPdf(publicProposalData(testInput()), {
    publicUrl: `https://exemplo.test/p/${TEST_TOKEN}`,
    code: 'CS-2026-TESTE123',
    issuedAt: '2026-12-08T12:00:00Z',
    brand: {representative: 'Representante de Teste', phone: '(91) 90000-0000', email: 'contato@example.com'},
  });
  assert.equal(new TextDecoder().decode(bytes.slice(0, 5)), '%PDF-');
  assert.ok(bytes.length > 10000, `PDF muito pequeno: ${bytes.length} bytes`);
  const {pages, text} = await extractText(bytes);
  assert.ok(pages >= 1 && pages <= 2, `esperado 1-2 páginas, veio ${pages}`);
  for (const expected of ['CoopSun Energia Solar', 'Energia solar com as contas claras', 'Cliente de Teste',
    '8 × 610 W', '4,88 kWp', '613,86', '131,02', '482,83', '61,10', '36,45', 'Fio B', 'CIP',
    `/p/${TEST_TOKEN}`, 'CS-2026-TESTE123']) {
    assert.ok(text.includes(expected), `texto extraído deveria conter "${expected}"`);
  }
  assert.ok(text.includes(normalize(DIDACTIC_NOTE)), 'frase didática exata (KB 26) deveria estar no rodapé');
});

test('PDF da proposta: nenhum custo interno, margem, comissão ou identificador vaza', async () => {
  const bytes = await generateProposalPdf(publicProposalData(testInput()), {issuedAt: '2026-12-08T12:00:00Z'});
  const {text} = await extractText(bytes);
  const lower = text.toLowerCase();
  for (const forbidden of ['margem', 'custo interno', 'comissão', 'fornecedor interno', '000.000.000-00', '90000-0000']) {
    assert.ok(!lower.includes(forbidden), `texto extraído não deveria conter "${forbidden}"`);
  }
  // Sem URL pública, o PDF orienta pedir o link (não inventa um token).
  assert.ok(text.includes('Peça à CoopSun o link público'), 'sem link, deveria orientar a pedir o link público');
});

test('PDF da proposta: entrada bruta é saneada pela mesma fonte pública', async () => {
  // Mesmo recebendo o SolarInput interno (com margem/comissão/fornecedor),
  // generateProposalPdf passa por publicProposalData antes de apresentar.
  const bytes = await generateProposalPdf(testInput({margin: 40, commission: 10, moduleCost: 9999}), {issuedAt: '2026-12-08T12:00:00Z'});
  const {text} = await extractText(bytes);
  const lower = text.toLowerCase();
  for (const forbidden of ['margem', 'comissão', 'fornecedor interno']) {
    assert.ok(!lower.includes(forbidden), `texto extraído não deveria conter "${forbidden}"`);
  }
  assert.ok(text.includes('613,86') && text.includes('131,02'), 'números públicos se mantêm após o saneamento');
});
