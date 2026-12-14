// Textos pré-formatados para compartilhar simulação e proposta no WhatsApp.
//
// Regras:
// - Só entram valores já calculados pelo simulador / pela proposta (lib/solar.ts
//   e lib/financial-comparison.ts). Nada é inventado aqui: este módulo só
//   formata (money/num) e monta o texto.
// - Economia e conta com solar são sempre "estimadas", com aviso de
//   conferência — nunca economia garantida.
// - O número da CoopSun é fixo: (91) 98888-1609 → wa.me/5591988881609.
// - O envio ao cliente usa o telefone informado na proposta, normalizado
//   para o formato internacional; telefone ausente ou inválido retorna null
//   e o chamador mostra a orientação, em vez de montar um link quebrado.
import {money,num} from './solar.ts';

export const COOPSUN_WHATSAPP_NUMBER='5591988881609';
export const COOPSUN_WHATSAPP_URL=`https://wa.me/${COOPSUN_WHATSAPP_NUMBER}`;

/** Monta o link wa.me com o texto codificado (encodeURIComponent). */
export function whatsappUrl(message:string){
 return `${COOPSUN_WHATSAPP_URL}?text=${encodeURIComponent(message)}`;
}

/**
 * Normaliza um telefone informado (ex.: "(91) 98888-1609") para o formato
 * internacional sem "+" usado pelo wa.me. Retorna null quando não dá para
 * formar um número brasileiro válido (10–11 dígitos, com ou sem DDI 55).
 */
export function normalizeWaPhone(phone:string):string|null{
 const digits=phone.replace(/\D/g,'');
 if(digits.length===12||digits.length===13){
  if(digits.startsWith('55'))return digits;
  return null;
 }
 if(digits.length===10||digits.length===11)return `55${digits}`;
 return null;
}

/** Link wa.me para um telefone informado, ou null quando inválido/ausente. */
export function whatsappUrlFor(phone:string,message:string){
 const normalized=normalizeWaPhone(phone);
 if(!normalized)return null;
 return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export type SimulationShareInput={
 name?:string;
 city?:string;
 /** Conta de referência mensal (o que o cliente paga hoje). */
 billValue:number;
 /** Consumo médio em kWh/mês usado no dimensionamento. */
 consumptionKwh:number;
 /** Potência dimensionada em kWp. */
 kwp:number;
 /** Conta mensal estimada com solar. */
 billWithSolar:number;
 /** Economia mensal estimada na conta. */
 monthlySavings:number;
 /** Projeção parcial (Fio B / tributos a conferir). */
 partial?:boolean;
};

export function simulationShareText(v:SimulationShareInput){
 const lines=['Olá, CoopSun! Fiz a Análise Gratuita da minha conta e quero conversar sobre o projeto.',''];
 if(v.name?.trim())lines.push(`Nome: ${v.name.trim()}`);
 if(v.city?.trim())lines.push(`Cidade: ${v.city.trim()}`);
 lines.push(`Conta atual: ${money(v.billValue)}`);
 lines.push(`Consumo: ${num(v.consumptionKwh,2)} kWh/mês`);
 lines.push(`Sistema dimensionado: ${num(v.kwp,2)} kWp`);
 lines.push(`Conta estimada com solar: ${money(v.billWithSolar)}/mês`);
 lines.push(`Economia estimada: ${money(v.monthlySavings)}/mês`);
 lines.push('','Valores estimados a partir da simulação — a confirmar na vistoria e na fatura.');
 if(v.partial)lines.push('Projeção parcial: há parcelas (Fio B e tributos) ainda a conferir.');
 return lines.join('\n');
}

export type ProposalShareInput={
 client?:string;
 code?:string;
 /** Potência do sistema em kWp. */
 kwp:number;
 /** Quantidade de módulos. */
 modules:number;
 /** Conta mensal estimada com solar. */
 billWithSolar:number;
 /** Economia mensal estimada na conta. */
 monthlySavings:number;
 /** Investimento do projeto. */
 investment:number;
 /** Projeção parcial (Fio B / tributos a conferir). */
 partial?:boolean;
 /** Link público da proposta, quando já gerado. */
 proposalUrl?:string;
 /**
  * Quem envia: 'client' (cliente escreve para a CoopSun, padrão) ou
  * 'coopsun' (a CoopSun envia o resumo ao cliente).
  */
 sender?:'client'|'coopsun';
};

export function proposalShareText(v:ProposalShareInput){
 const sender=v.sender??'client';
 const lines=[
  sender==='coopsun'
   ?'Olá! Aqui é a CoopSun Energia Solar. Segue o resumo da sua proposta:'
   :'Olá, CoopSun! Recebi a proposta de energia solar e quero conversar sobre ela.',
  '',
 ];
 if(v.code?.trim())lines.push(`Proposta: ${v.code.trim()}`);
 if(v.client?.trim())lines.push(`Cliente: ${v.client.trim()}`);
 lines.push(`Sistema: ${num(v.kwp,2)} kWp · ${v.modules} módulos`);
 lines.push(`Conta estimada com solar: ${money(v.billWithSolar)}/mês`);
 lines.push(`Economia estimada: ${money(v.monthlySavings)}/mês`);
 lines.push(`Investimento: ${money(v.investment)}`);
 if(v.proposalUrl?.trim())lines.push(`Proposta completa: ${v.proposalUrl.trim()}`);
 lines.push('','Valores estimados — a confirmar na vistoria e no contrato.');
 if(v.partial)lines.push('Projeção parcial: há parcelas (Fio B e tributos) ainda a conferir.');
 return lines.join('\n');
}
