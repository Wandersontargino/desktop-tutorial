// Filtro comercial do WhatsApp — regra de privacidade dura do projeto.
//
// O número +55 91 98888-1609 é ao mesmo tempo o pessoal e o profissional do
// Wanderson. Só é tratada como comercial a conversa com intenção identificável:
// (a) palavra-chave de campanha na primeira mensagem; (b) texto sobre energia
// solar, conta de luz, placa/painel, orçamento, instalação, limpeza de placas
// ou manutenção; (c) referral de anúncio/link ou botão de template.
// Qualquer outra coisa é pessoal: não se responde e o texto não é gravado.
// O filtro é conservador de propósito: na dúvida, ignora.
//
// A classificação lê apenas o texto da mensagem recebida (ou a legenda de uma
// mídia). Mensagens sem texto (foto, áudio, sticker sem legenda) não têm
// intenção identificável por si só e são ignoradas, salvo referral/botão ou
// conversa comercial já aberta (tratada em webhook.ts, fora deste módulo).

// Palavras-chave das campanhas (comentários dos Reels/carrosséis). Comparadas
// como token inteiro do texto normalizado (sem acentos, minúsculas), para que
// "ar" e "sol" não casem dentro de outras palavras ("chegar", "solto").
//
// Achado 10 da auditoria de 2026-12-12: 'conta', 'ar', 'sol' e 'hora' são
// genéricas demais para casar dentro de qualquer frase ("que horas são?",
// "liga o ar", "minha conta no banco") e capturavam conversa pessoal. Saíram
// daqui; só as inequívocas ficam como token livre. As quatro genéricas
// continuam valendo apenas como mensagem isolada (BARE_KEYWORDS): quem
// responde só "CONTA" no WhatsApp está usando a palavra-chave da campanha.
export const CAMPAIGN_KEYWORDS=['simulacao','fiob','limpeza','apagao','erros','guia'] as const;
export const BARE_KEYWORDS=['conta','ar','sol','hora'] as const;
// "fio b" digitado com espaço vira dois tokens; a frase cobre esse caso.
const CAMPAIGN_PHRASES=['fio b'];
// Termos e frases de intenção comercial (texto normalizado). Frases primeiro,
// depois tokens isolados. Lista fechada e revisável — ampliar exige intenção
// comercial inequívoca, nunca termos genéricos de conversa ("preço" sozinho,
// por exemplo, aparece em conversa pessoal e fica de fora).
export const COMMERCIAL_PHRASES=[
 'energia solar','conta de luz','conta de energia','placa solar','painel solar',
 'sistema solar','energia fotovoltaica','limpeza de placa','limpeza de placas',
 'limpeza de painel','limpeza de paineis','limpeza dos paineis','orcamento de energia',
 'orcamento solar','instalacao de placa','instalacao de painel','instalar placa',
 'instalar painel','instalar energia solar','manutencao de placa','manutencao de painel',
 'manutencao do sistema solar','simulacao de energia','simulacao solar','quero orcamento',
 'fazer orcamento','pedir orcamento','quanto custa instalar','quanto custa o sistema',
 'valor do sistema solar','preco do sistema solar','preco da placa solar',
] as const;
export const COMMERCIAL_TOKENS=[
 'fotovoltaico','fotovoltaica','inversor','homologacao','simulacao','simular',
 'orcamento','placas','paineis','geracao distribuida',
] as const;

export function normalizeText(value:string){
 return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
}
export const tokensOf=(normalized:string)=>normalized.split(/[^a-z0-9]+/).filter(Boolean);

export type Classification={commercial:boolean;reason:string;matched?:string};
export type ClassifyInput={text?:string;hasReferral?:boolean;isButtonReply?:boolean};
// Opt-out (achado 10): "pare", "sair", "cancelar" e variações encerram o
// tratamento comercial da conversa. Regra conservadora contra falsos
// positivos ("vou sair daqui a pouco" não é opt-out): vale a palavra isolada
// (mensagem inteira) ou frase explícita de recusa. O webhook decide quando
// aplicar: com conversa existente, qualquer uma destas formas vale; sem
// conversa, só a palavra isolada registra o opt-out.
const OPT_OUT_WORDS=new Set(['pare','sair','cancelar','cancele','descadastrar','remover','remova','stop']);
const OPT_OUT_PHRASES=['pare de','nao quero','cancele','cancelar','descadastrar','remova meu','remover meu','stop'];
export function isOptOutMessage(text?:string):boolean{
 const normalized=normalizeText(text||'');
 if(!normalized)return false;
 if(OPT_OUT_WORDS.has(normalized))return true;
 return OPT_OUT_PHRASES.some(phrase=>normalized.includes(phrase));
}
// Só a palavra isolada ("PARE", "SAIR"): registra o opt-out mesmo sem
// conversa anterior, para um contato que nunca abriu atendimento comercial
// também ser respeitado.
export const isBareOptOutWord=(text?:string)=>OPT_OUT_WORDS.has(normalizeText(text||''));
export function classifyMessage(input:ClassifyInput):Classification{
 if(input.hasReferral)return {commercial:true,reason:'referral de anúncio/link'};
 if(input.isButtonReply)return {commercial:true,reason:'resposta a botão de template'};
 const normalized=normalizeText(input.text||'');
 if(!normalized)return {commercial:false,reason:'sem texto classificável'};
 const tokens=new Set(tokensOf(normalized));
 for(const keyword of CAMPAIGN_KEYWORDS)if(tokens.has(keyword))return {commercial:true,reason:'palavra-chave de campanha',matched:keyword};
 if(tokens.size===1)for(const keyword of BARE_KEYWORDS)if(tokens.has(keyword))return {commercial:true,reason:'palavra-chave de campanha (isolada)',matched:keyword};
 for(const phrase of CAMPAIGN_PHRASES)if(` ${normalized} `.includes(` ${phrase} `))return {commercial:true,reason:'palavra-chave de campanha',matched:phrase};
 for(const phrase of COMMERCIAL_PHRASES)if(normalized.includes(phrase))return {commercial:true,reason:'intenção comercial no texto',matched:phrase};
 for(const token of COMMERCIAL_TOKENS)if(token.includes(' ')?normalized.includes(token):tokens.has(token))return {commercial:true,reason:'intenção comercial no texto',matched:token};
 return {commercial:false,reason:'sem intenção comercial identificável'};
}
