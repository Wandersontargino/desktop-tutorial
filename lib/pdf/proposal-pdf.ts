// PDF da proposta (Integração 2): documento A4 gerado a partir da MESMA fonte
// da página pública /p/{token} — publicProposalData (lib/proposal-share.ts) —
// e dos mesmos motores de cálculo que a página usa (financialComparison +
// calculate + projectExpenses via x.fiscal). Nenhum número é recalculado em
// paralelo aqui: este módulo só apresenta o que os motores já calcularam.
// Custos internos, margem e comissão nunca entram: a entrada passa por
// publicProposalData (clientSafeProject) antes de qualquer leitura.
import {PDFDocument, rgb, type PDFFont, type PDFPage} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import {calculate, money, num, paybackLabel, type SolarInput} from '../solar.ts';
import {financialComparison} from '../financial-comparison.ts';
import {roundMoney} from '../fiscal.ts';
import {publicProposalData} from '../proposal-share.ts';
import {LOGO_LIMPO_PNG_BASE64} from './assets/logo-limpo-base64.ts';
import {POPPINS_REGULAR_BASE64} from './assets/poppins-regular-base64.ts';
import {POPPINS_BOLD_BASE64} from './assets/poppins-bold-base64.ts';

// Frase didática obrigatória (KB 26), idêntica à dos conteúdos públicos.
export const DIDACTIC_NOTE = 'Exemplo didático. O valor da sua casa depende do seu consumo e de quanto você usa na hora do sol — em Ananindeua, o solar também pode baixar a faixa da iluminação pública; a regra varia por município. Peça a simulação com a sua conta.';

export type ProposalPdfBrand = {company?: string; representative?: string; phone?: string; email?: string};
export type ProposalPdfOptions = {
  // URL pública /p/{token} quando houver (validada pelo chamador/endpoint).
  publicUrl?: string | null;
  // Data de emissão do PDF (validade conta a partir dela, como na página pública).
  issuedAt?: Date | string;
  // Código da proposta exibido na página pública (ex.: CS-2026-1A2B3C4D).
  code?: string;
  brand?: ProposalPdfBrand | null;
};

const PAGE_W = 595.28, PAGE_H = 841.89; // A4 em pontos
const MARGIN = 48, CONTENT_W = PAGE_W - MARGIN * 2;
const FOOTER_H = 88; // zona reservada ao rodapé (frase didática + página)
const hex = (h: number) => rgb(((h >> 16) & 0xff) / 255, ((h >> 8) & 0xff) / 255, (h & 0xff) / 255);
const BLUE = hex(0x1e88e5);
const LIGHT_BLUE = hex(0x64b5f6);
const YELLOW = hex(0xffc107);
const BG = hex(0xf2f4f7);
const TEXT = hex(0x333333);
const MUTED = hex(0x5f6b7a);
const WHITE = rgb(1, 1, 1);
const LINE = hex(0xd8dee6);

function base64Bytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}
// Normaliza espaços não separáveis do Intl e caracteres fora do repertório
// usado, para o texto extraível ficar estável.
const clean = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();

export async function generateProposalPdf(data: SolarInput, options: ProposalPdfOptions = {}): Promise<Uint8Array> {
  const p = publicProposalData(data);
  const x = financialComparison(p);
  const c = calculate(x.projectionInput);
  const f = x.fiscal;
  const t = p.proposalDetails;
  const issued = options.issuedAt ? new Date(options.issuedAt) : new Date();
  const validUntil = new Date(issued); validUntil.setDate(validUntil.getDate() + (p.validity || 0));
  const fmtDate = (d: Date) => d.toLocaleDateString('pt-BR', {timeZone: 'America/Fortaleza', day: '2-digit', month: '2-digit', year: 'numeric'});
  const preliminary = !p.costsConfirmed || !p.tariffConfirmed;

  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const regular = await doc.embedFont(base64Bytes(POPPINS_REGULAR_BASE64), {subset: true});
  const bold = await doc.embedFont(base64Bytes(POPPINS_BOLD_BASE64), {subset: true});
  const logo = await doc.embedPng(base64Bytes(LOGO_LIMPO_PNG_BASE64));
  doc.setTitle('Proposta de energia solar · CoopSun');
  doc.setAuthor('CoopSun Energia Solar');
  doc.setSubject('Proposta de energia solar com as contas claras');
  doc.setCreator('CoopSun');

  const pages: PDFPage[] = [];
  let page!: PDFPage, y = 0;

  const wrap = (text: string, font: PDFFont, size: number, maxWidth: number): string[] => {
    const words = clean(text).split(' ').filter(Boolean);
    const lines: string[] = []; let line = '';
    for (const w of words) {
      const trial = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(trial, size) <= maxWidth || !line) line = trial;
      else { lines.push(line); line = w; }
    }
    if (line) lines.push(line);
    return lines;
  };
  const drawText = (text: string, px: number, py: number, font: PDFFont, size: number, color = TEXT) =>
    page.drawText(clean(text), {x: px, y: py, font, size, color});
  const textRight = (text: string, rightX: number, py: number, font: PDFFont, size: number, color = TEXT) =>
    drawText(text, rightX - font.widthOfTextAtSize(clean(text), size), py, font, size, color);
  const paragraph = (text: string, font: PDFFont, size: number, color = TEXT, leading = size * 1.45, maxWidth = CONTENT_W, px = MARGIN) => {
    for (const line of wrap(text, font, size, maxWidth)) { drawText(line, px, y, font, size, color); y -= leading; }
  };

  const drawHeader = () => {
    const logoH = 42, logoW = logoH * (logo.width / logo.height);
    page.drawImage(logo, {x: MARGIN, y: PAGE_H - 34 - logoH, width: logoW, height: logoH});
    textRight('CoopSun Energia Solar', PAGE_W - MARGIN, PAGE_H - 48, bold, 13, BLUE);
    textRight('Energia solar com as contas claras', PAGE_W - MARGIN, PAGE_H - 64, regular, 9, MUTED);
    page.drawRectangle({x: MARGIN, y: PAGE_H - 84, width: CONTENT_W, height: 3, color: YELLOW});
    y = PAGE_H - 104;
  };
  const newPage = () => { page = doc.addPage([PAGE_W, PAGE_H]); pages.push(page); drawHeader(); };
  const ensure = (needed: number) => { if (y - needed < FOOTER_H + 16) newPage(); };
  const sectionTitle = (title: string, subtitle?: string, minNext = 0) => {
    ensure((subtitle ? 54 : 40) + minNext);
    y -= 8;
    page.drawRectangle({x: MARGIN, y: y - 4, width: 4, height: 15, color: BLUE});
    drawText(title, MARGIN + 12, y, bold, 12.5, TEXT); y -= 16;
    if (subtitle) { paragraph(subtitle, regular, 8.5, MUTED, 12); }
    y -= 4;
  };

  newPage();

  // Bloco de abertura: código, datas, cliente e cidade (só dados públicos).
  page.drawRectangle({x: MARGIN, y: y - 74, width: CONTENT_W, height: 84, color: BG});
  page.drawRectangle({x: MARGIN, y: y - 74, width: CONTENT_W, height: 84, borderColor: LINE, borderWidth: 0.75});
  const meta = [`PROPOSTA DE ENERGIA SOLAR`, options.code, fmtDate(issued)].filter(Boolean).join('  ·  ');
  drawText(meta, MARGIN + 14, y - 2, bold, 8, BLUE);
  drawText('Energia para o seu próximo passo.', MARGIN + 14, y - 24, bold, 16, TEXT);
  const who = [p.client ? `Preparada para ${p.client}` : 'Preparada para você', p.city].filter(Boolean).join('  ·  ');
  drawText(who, MARGIN + 14, y - 42, regular, 10, TEXT);
  drawText(`Validade: ${fmtDate(validUntil)} (${p.validity} dias).`, MARGIN + 14, y - 58, regular, 9, MUTED);
  y -= 92;

  if (preliminary) {
    ensure(34);
    page.drawRectangle({x: MARGIN, y: y - 24, width: CONTENT_W, height: 32, color: rgb(1, 0.97, 0.85), borderColor: YELLOW, borderWidth: 0.75});
    const keepY = y; y -= 8;
    paragraph('Estimativas preliminares: as premissas de tarifa e de custos ainda não foram confirmadas. Os valores abaixo serão confirmados com a sua conta e a vistoria.', regular, 8.5, TEXT, 11.5, CONTENT_W - 24, MARGIN + 12);
    y = Math.min(y, keepY - 32) - 10;
  }

  // Sistema dimensionado.
  sectionTitle('O sistema proposto', 'Dimensionamento estimado a partir do consumo informado, sujeito à vistoria.');
  const cards: Array<[string, string, string]> = [
    ['MÓDULOS', `${c.modules} × ${num(p.moduleW)} W`, t?.moduleBrand || 'Marca / modelo a confirmar'],
    ['POTÊNCIA', `${num(c.kwp, 2)} kWp`, `Inversor de ${num(p.inverterKw, 2)} kW · ${p.systemType ?? 'on-grid'}`],
    ['GERAÇÃO ESTIMADA', `${num(c.monthlyGeneration)} kWh/mês`, `Meta de ${num(c.target)} kWh/mês`],
  ];
  ensure(66);
  const cardW = (CONTENT_W - 16) / 3;
  cards.forEach(([label, value, sub], i) => {
    const cx = MARGIN + i * (cardW + 8);
    page.drawRectangle({x: cx, y: y - 56, width: cardW, height: 62, color: WHITE, borderColor: LINE, borderWidth: 0.75});
    page.drawRectangle({x: cx, y: y - 3, width: cardW, height: 3, color: i === 1 ? YELLOW : LIGHT_BLUE});
    drawText(label, cx + 10, y - 16, bold, 7.5, MUTED);
    drawText(value, cx + 10, y - 33, bold, 13, BLUE);
    drawText(sub.length > 34 ? `${sub.slice(0, 33)}…` : sub, cx + 10, y - 48, regular, 7.5, MUTED);
  });
  y -= 72;
  paragraph(`Consumo médio considerado: ${num(x.consumption)} kWh/mês.${t?.inverterBrand ? ` Inversor: ${t.inverterBrand}.` : ''}`, regular, 9, MUTED);

  // Conta atual x conta restante, itemizada como na página pública.
  sectionTitle('Sua conta: antes e depois', 'Estimativas mensais médias do primeiro ano, com a conta restante decomposta como na proposta online.');
  ensure(78);
  const boxW = (CONTENT_W - 74) / 2;
  const drawBillBox = (bx: number, label: string, value: number, fill: ReturnType<typeof rgb>, labelColor: ReturnType<typeof rgb>, valueColor: ReturnType<typeof rgb>) => {
    page.drawRectangle({x: bx, y: y - 62, width: boxW, height: 68, color: fill});
    drawText(label, bx + 12, y - 14, bold, 8, labelColor);
    drawText(money(value), bx + 12, y - 40, bold, 20, valueColor);
    drawText('por mês (média estimada)', bx + 12, y - 55, regular, 7.5, labelColor);
  };
  drawBillBox(MARGIN, x.usesInvoice ? 'CONTA ATUAL (FATURA)' : 'CONTA ATUAL ESTIMADA', x.current, BG, MUTED, TEXT);
  drawBillBox(MARGIN + boxW + 74, 'CONTA RESTANTE ESTIMADA', x.after, BLUE, WHITE, WHITE);
  const reductionPct = x.current > 0 ? (x.current - x.after) / x.current * 100 : 0;
  page.drawCircle({x: MARGIN + boxW + 37, y: y - 28, size: 27, color: YELLOW});
  const pctText = `-${num(reductionPct, 1)}%`;
  drawText(pctText, MARGIN + boxW + 37 - bold.widthOfTextAtSize(pctText, 10) / 2, y - 32, bold, 10, TEXT);
  y -= 76;

  // Contas reais vinculadas (mesmos números do Raio-X): a comparação
  // antes/depois que o documento do cliente deve exibir. Só aparece quando
  // há referência e comparação vinculadas; sem elas, valem as estimativas.
  const realBills = p.billComparison;
  if (realBills?.before && realBills?.after) {
    ensure(96);
    drawText('Contas reais vinculadas', MARGIN, y, bold, 10, TEXT); y -= 16;
    paragraph(`Antes do solar (${realBills.before.reference}): ${money(realBills.before.total)} · ${num(realBills.before.consumption, 2)} kWh no ciclo.`, regular, 9, TEXT, 13);
    paragraph(`Com solar (${realBills.after.reference}): ${money(realBills.after.total)} · ${num(realBills.after.compensatedKwh, 2)} kWh compensados${realBills.after.fioB !== null ? ` · Fio B ${money(realBills.after.fioB)}` : ''}${realBills.after.lighting > 0 ? ` · CIP ${money(realBills.after.lighting)}` : ''}.`, regular, 9, TEXT, 13);
    if (realBills.difference !== null) paragraph(`Diferença entre estas contas: ${money(Math.abs(realBills.difference))} ${realBills.difference >= 0 ? 'a menos' : 'a mais'} na conta com solar.`, bold, 9, TEXT, 13);
    paragraph('São valores cobrados em períodos e consumos diferentes. A diferença histórica não garante a economia dos próximos meses.', regular, 8, MUTED, 11);
    y -= 8;
  }

  // Tabela de encargos: mesmas linhas da página pública (x.fiscal.charges).
  const rows = f.charges.filter(ch => ch.gross > 0.004 || ['fioB', 'compensationTax', 'lighting'].includes(ch.id));
  const rowH = 17;
  ensure(rows.length * rowH + 70);
  drawText('Como a conta restante é formada', MARGIN, y, bold, 10, TEXT); y -= 8;
  rows.forEach((ch, i) => {
    y -= rowH;
    if (i % 2 === 0) page.drawRectangle({x: MARGIN, y: y - 4, width: CONTENT_W, height: rowH, color: BG});
    drawText(ch.label, MARGIN + 8, y, regular, 9, TEXT);
    const pending = (ch.id === 'fioB' && f.pendingFio) || (ch.id === 'compensationTax' && f.pendingCompensation);
    textRight(pending ? 'A conferir' : money(ch.gross), PAGE_W - MARGIN - 8, y, regular, 9, pending ? MUTED : TEXT);
  });
  const rounding = roundMoney(x.after - rows.reduce((s, ch) => s + roundMoney(ch.gross), 0));
  if (rounding !== 0) {
    y -= rowH;
    drawText('Ajuste de arredondamento', MARGIN + 8, y, regular, 9, MUTED);
    textRight(money(rounding), PAGE_W - MARGIN - 8, y, regular, 9, MUTED);
  }
  y -= rowH;
  page.drawRectangle({x: MARGIN, y: y - 4, width: CONTENT_W, height: rowH, color: BLUE});
  drawText('Conta da concessionária (restante)', MARGIN + 8, y, bold, 9.5, WHITE);
  textRight(money(x.after), PAGE_W - MARGIN - 8, y, bold, 9.5, WHITE);
  y -= rowH;
  drawText('Reserva de manutenção', MARGIN + 8, y, regular, 9, TEXT);
  textRight(money(x.maintenance), PAGE_W - MARGIN - 8, y, regular, 9, TEXT);
  y -= rowH;
  page.drawRectangle({x: MARGIN, y: y - 4, width: CONTENT_W, height: rowH, color: BG, borderColor: LINE, borderWidth: 0.5});
  drawText('Gasto mensal estimado · compra à vista', MARGIN + 8, y, bold, 9.5, TEXT);
  textRight(money(x.cashTotal), PAGE_W - MARGIN - 8, y, bold, 9.5, TEXT);
  y -= 26;
  paragraph('Os tributos destacados já integram as tarifas brutas; não são somados de novo. O Fio B incide sobre a energia compensada conforme a regra vigente, e a iluminação pública (CIP) segue a faixa do município.', regular, 8, MUTED, 11);
  if (x.partial) paragraph('Projeção parcial: encargos marcados como "A conferir" dependem da confirmação na sua fatura.', regular, 8, MUTED, 11);

  // Economia, investimento e retorno.
  sectionTitle('Economia, investimento e retorno', 'Projeção com as premissas informadas; estimativas não garantem fatura fixa.', 70);
  // Economia mensal canônica da plataforma (calculate().monthlySavings, a
  // mesma do caso público KB 26: 409 kWh -> R$ 482,83). Na base de fatura, a
  // referência é o total recorrente da fatura, como no ResultSummary público.
  const billSaving = x.usesInvoice ? roundMoney(x.current - x.after) : roundMoney(c.monthlySavings);
  ensure(64);
  page.drawRectangle({x: MARGIN, y: y - 54, width: CONTENT_W, height: 60, color: BG, borderColor: LINE, borderWidth: 0.75});
  drawText('ECONOMIA ESTIMADA NA CONTA', MARGIN + 12, y - 12, bold, 8, MUTED);
  drawText(`${money(billSaving)}/mês`, MARGIN + 12, y - 34, bold, 18, BLUE);
  const year1 = x.annual[0]?.saving;
  if (year1 !== undefined) drawText(`No primeiro ano, a economia estimada é de ${money(year1)} (conta e manutenção consideradas).`, MARGIN + 12, y - 49, regular, 8.5, TEXT);
  y -= 70;
  const facts: Array<[string, string]> = [
    ['Investimento estimado', money(x.price)],
  ];
  if (x.partial) facts.push(['Retorno estimado (payback)', 'A confirmar']);
  else if (x.payback !== null) facts.push(['Retorno estimado (payback)', paybackLabel(x.payback)]);
  if (x.installment > 0 && x.months > 0) facts.push(['Financiamento simulado', `${money(x.installment)}/mês · ${x.months} meses${x.down > 0 ? ` · entrada de ${money(x.down)}` : ''}`]);
  for (const [label, value] of facts) {
    ensure(18);
    drawText(label, MARGIN, y, regular, 9.5, MUTED);
    textRight(value, PAGE_W - MARGIN, y, bold, 9.5, TEXT);
    y -= 17;
  }
  y -= 2;
  paragraph('O retorno depende do consumo real, de quanto da geração é usado na hora do sol e das tarifas vigentes em cada ano. O financiamento é uma simulação; as condições finais dependem da análise da instituição financeira.', regular, 8, MUTED, 11);

  // Escopo e condições (mesmos textos públicos da proposta).
  sectionTitle('Escopo e condições');
  paragraph(`Fornecimento e serviços: ${p.scope || 'Escopo a definir na cotação.'}`, regular, 9, TEXT, 13);
  if (t) {
    paragraph(`Entrega e suporte: ${t.delivery || 'Cronograma após vistoria, estoque e etapas da distribuidora.'}${t.support ? ` ${t.support}` : ''}`, regular, 9, TEXT, 13);
    paragraph(`Garantias informadas: módulos ${t.moduleWarranty || 'a confirmar'} · desempenho ${t.performanceWarranty || 'a confirmar'} · inversor ${t.inverterWarranty || 'a confirmar'} · instalação ${t.installationWarranty || 'a confirmar'}.`, regular, 9, TEXT, 13);
    if (t.paymentTerms) paragraph(`Condições de pagamento: ${t.paymentTerms}`, regular, 9, TEXT, 13);
    if (t.exclusions) paragraph(t.exclusions, regular, 9, TEXT, 13);
  }
  if (p.notes) paragraph(p.notes, regular, 9, MUTED, 13);

  // Link rastreável: o PDF não substitui a página pública.
  ensure(58);
  y -= 4;
  page.drawRectangle({x: MARGIN, y: y - 46, width: CONTENT_W, height: 52, color: BLUE});
  drawText('Veja esta proposta online', MARGIN + 12, y - 12, bold, 10.5, WHITE);
  if (options.publicUrl) {
    drawText('A página online traz os mesmos números, sempre atualizados:', MARGIN + 12, y - 27, regular, 8.5, WHITE);
    const url = clean(options.publicUrl);
    const size = regular.widthOfTextAtSize(url, 8.5) > CONTENT_W - 24 ? 7.5 : 8.5;
    drawText(url, MARGIN + 12, y - 41, bold, size, YELLOW);
  } else {
    drawText('Peça à CoopSun o link público desta proposta para acompanhar os números atualizados.', MARGIN + 12, y - 29, regular, 8.5, WHITE);
  }
  y -= 60;

  // Rodapé em todas as páginas: frase didática exata, contato e paginação.
  const contact = [options.brand?.representative, options.brand?.phone, options.brand?.email].filter(Boolean).join('  ·  ');
  pages.forEach((pg, i) => {
    const saved = page; page = pg;
    page.drawLine({start: {x: MARGIN, y: FOOTER_H - 6}, end: {x: PAGE_W - MARGIN, y: FOOTER_H - 6}, thickness: 0.75, color: LINE});
    let fy = FOOTER_H - 20;
    for (const line of wrap(DIDACTIC_NOTE, regular, 7.5, CONTENT_W)) { drawText(line, MARGIN, fy, regular, 7.5, MUTED); fy -= 10.5; }
    if (contact) { drawText(contact, MARGIN, fy - 2, regular, 7.5, MUTED); }
    textRight(`Página ${i + 1} de ${pages.length}`, PAGE_W - MARGIN, fy - 2, regular, 7.5, MUTED);
    page = saved;
  });

  return doc.save();
}
