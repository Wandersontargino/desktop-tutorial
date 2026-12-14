// Atendimento virtual do Portal — "Muse", a atendente virtual da CoopSun.
// Chat por TEXTO, guiado e baseado em regras (árvore de decisão, sem LLM,
// custo zero — nenhuma chave de API, nenhum serviço externo). Construído a
// partir do desenho de docs/fluxo-qualificacao-guiada.md, adaptado ao
// Portal (a qualificação vive no chat embutido, não na apresentação).
//
// Passos (uma pergunta por vez): intenção → nome → cidade → imóvel próprio
// ou alugado → valor da conta (ou envio da conta) → o que precisa
// (simulação, limpeza ou manutenção) → resumo conferível → WhatsApp.
// É PRÉ-atendimento: não promete preço, desconto ou prazo — a cotação e o
// atendimento final são com o Wanderson no WhatsApp.
//
// Filtro anti-abuso (14/12 ~17:01): a primeira pergunta é a intenção —
// "você é cliente final ou trabalha com energia solar?". Quem trabalha com
// solar vai para o caminho B2B (serviços da CoopSun para integradoras —
// limpeza e manutenção — e contato via WhatsApp como parceiro) e NÃO recebe
// a cotação gratuita de consumidor. O limite de 3 análises/mês por cadastro
// (lib/usage-limit.ts) vale para a análise de simulação do chat, como no
// simulador. Voz fica para fase posterior (precisa de serviço e orçamento).
import {simulatePublicBill,type PublicSimulation} from './public-simulator.ts';
import {simulationShareText} from './whatsapp-share.ts';

export const ATTENDANT_NAME='Muse';
export const ATTENDANT_ROLE='atendente virtual da CoopSun';

export const BOT_GREETING=`Oi! Eu sou a ${ATTENDANT_NAME}, a ${ATTENDANT_ROLE}. Vou te ajudar em poucos passos — sem compromisso. Para começar: você é cliente final ou trabalha com energia solar?`;

/** Todas as falas fixas do bot num só lugar — os testes varrem este objeto
 * para garantir que nenhuma promete preço, desconto, prazo ou economia
 * garantida. */
export const BOT_TEXTS={
 greeting:BOT_GREETING,
 askName:'Qual é o seu nome? (Só o nome — não precisa informar CPF ou CNPJ.)',
 askCity:'Em qual cidade fica o imóvel?',
 askOwnership:'O imóvel é próprio ou alugado?',
 askBill:'Qual o valor médio da sua conta de luz por mês? Você pode digitar o valor ou enviar a foto (ou o PDF) da conta.',
 askInterest:'O que você precisa?',
 b2bTitle:'Parceria com integradoras',
 b2bBody:'A CoopSun atende integradoras e vendedores de energia solar com limpeza e manutenção de sistemas — o serviço avulso da CoopSun, executado por parceiros técnicos. A cotação gratuita de consumidor é para quem vai instalar o sistema em casa ou no comércio. Como parceiro, o caminho é falar direto com o Wanderson no WhatsApp.',
 b2bName:'Seu nome (opcional, vai junto na mensagem)',
 gateTitle:'Cadastre-se para ver a sua análise',
 gateBody:'Para ver a sua análise, cadastre-se primeiro: é grátis, sem senha e leva menos de 1 minuto. Depois do cadastro, a análise aparece direto.',
 limitTitle:'Análises gratuitas deste mês encerradas',
 limitBody:'Você já usou as 3 análises gratuitas deste mês. Para continuar, fale com a CoopSun no WhatsApp — a gente faz a análise com você e já deixa a cotação encaminhada.',
 summaryTitle:'Confira o resumo antes de enviar',
 serviceTitle:'Confira o seu pedido antes de enviar',
 unknown:'Ainda não sei responder isso — o atendimento final é com o Wanderson. Quer que eu te passe para ele no WhatsApp?',
 human:'Claro — te passo para o Wanderson no WhatsApp. Ele atende pessoalmente.',
 price:'O preço depende do tamanho do sistema e da vistoria — por isso eu não informo preço por aqui. A simulação mostra a economia estimada, e a cotação final é com o Wanderson no WhatsApp.',
 discount:'Não prometo desconto por aqui — a condição final é com o Wanderson no WhatsApp.',
 deadline:'O prazo depende da vistoria e da homologação na distribuidora — a confirmação é com o Wanderson no WhatsApp.',
 fioB:'O Fio B é a parte da conta que paga a rede da distribuidora e incide só sobre a energia compensada. Em 2026 é 60%, em 2027 vai para 75% e em 2028 para 90% — a partir de 2029, a regra é definida pela ANEEL. Tem o tópico completo na área de estudo do Portal.',
 horaCerta:'A Tarifa Hora Certa foi aprovada pela ANEEL em 11/12/2026: o preço do kWh vai mudar conforme o horário, e os benefícios da Lei 14.300/2022 são preservados. O enquadramento automático começa em abril de 2028. Tem o tópico completo na área de estudo do Portal.',
 cadastro:'O cadastro é grátis, sem senha e leva menos de 1 minuto. Depois dele, você usa as ferramentas gratuitas direto — simulador, envio da conta, estudo e notícias.',
 back:'Voltar e corrigir',
} as const;

export type Intent='cliente'|'solar';
export type Ownership='proprio'|'alugado';
export type Interest='simulacao'|'limpeza'|'manutencao';

export const INTEREST_LABELS:Record<Interest,string>={simulacao:'Simulação — quanto cai a conta',limpeza:'Limpeza de placas',manutencao:'Manutenção do sistema'};

export type ChatAnswers={
 intent?:Intent;
 name?:string;
 city?:string;
 ownership?:Ownership;
 billValue?:number;
 consumptionKwh?:number;
 interest?:Interest;
};

export function parseBrNumber(s:string):number{
 const v=s.trim();
 if(!v)return NaN;
 return v.includes(',')?Number(v.replace(/\./g,'').replace(',','.')):Number(v);
}

const CPF_CNPJ_LIKE=/^\d[\d.\-/ ]{10,}$/;
export function validateName(value:string):{ok:true;value:string}|{ok:false;error:string}{
 const v=value.trim();
 if(v.length<2)return {ok:false,error:'Me diz o seu nome (pelo menos 2 letras).'};
 if(v.length>80)return {ok:false,error:'Esse nome ficou longo demais — me diz só o primeiro nome.'};
 if(CPF_CNPJ_LIKE.test(v))return {ok:false,error:'Não precisa informar CPF ou CNPJ — só o nome já ajuda.'};
 return {ok:true,value:v};
}

export function validateCity(value:string):{ok:true;value:string}|{ok:false;error:string}{
 const v=value.trim();
 if(v.length<2)return {ok:false,error:'Em qual cidade fica o imóvel?'};
 if(v.length>100)return {ok:false,error:'Essa cidade ficou longa demais.'};
 return {ok:true,value:v};
}

export function validateBill(value:string):{ok:true;value:number}|{ok:false;error:string}{
 const v=parseBrNumber(value);
 if(!Number.isFinite(v)||v<30||v>50000)return {ok:false,error:'Informe o valor da conta entre R$ 30 e R$ 50.000 por mês.'};
 return {ok:true,value:v};
}

/** Resposta do bot para texto livre (regras, sem LLM). Devolve null quando
 * o texto não casa com nenhuma regra — o componente mostra a resposta
 * padrão de encaminhamento ao WhatsApp. */
export function freeTextReply(text:string):{reply:string;studyAnchor?:string}|null{
 const t=text.toLowerCase();
 if(/\bfio\s*b\b/.test(t))return {reply:BOT_TEXTS.fioB,studyAnchor:'fio-b'};
 if(/hora\s*certa/.test(t))return {reply:BOT_TEXTS.horaCerta,studyAnchor:'hora-certa'};
 if(/preç|custo|quanto custa|valor da instala|orçamento|orcamento/.test(t))return {reply:BOT_TEXTS.price};
 if(/desconto|promo/.test(t))return {reply:BOT_TEXTS.discount};
 if(/prazo|quando instala|demora/.test(t))return {reply:BOT_TEXTS.deadline};
 if(/limpeza|limpar/.test(t))return {reply:'Limpeza de placas é o serviço avulso da CoopSun. Me diz o valor da sua conta que eu preparo o pedido para o Wanderson.'};
 if(/manuten/.test(t))return {reply:'Manutenção do sistema é o serviço avulso da CoopSun. Me diz o valor da sua conta que eu preparo o pedido para o Wanderson.'};
 if(/cadastro|cadastrar/.test(t))return {reply:BOT_TEXTS.cadastro};
 if(/humano|atendente|pessoa|falar com/.test(t))return {reply:BOT_TEXTS.human};
 if(/^(oi|olá|ola|bom dia|boa tarde|boa noite)\b/.test(t))return {reply:'Oi! Você é cliente final ou trabalha com energia solar?'};
 return null;
}

/** Mensagem de parceiro (caminho B2B): sem simulação, sem cotação gratuita. */
export function partnerShareText(name?:string):string{
 return `Olá, CoopSun!${name?` Meu nome é ${name}.`:''} Trabalho com energia solar e quero conversar sobre parceria (limpeza e manutenção para integradoras).`;
}

/** Mensagem de pedido de serviço (limpeza/manutenção): o atendimento final
 * é no WhatsApp; o chat só prepara o pedido. */
export function serviceShareText(a:Required<Pick<ChatAnswers,'name'|'city'|'billValue'|'interest'>> & Pick<ChatAnswers,'ownership'>):string{
 const money=(v:number)=>`R$ ${v.toFixed(2).replace('.',',')}`;
 const interest=a.interest==='limpeza'?'limpeza de placas':'manutenção do sistema';
 return `Olá, CoopSun! Meu nome é ${a.name}, de ${a.city}. Quero ${interest}. Meu imóvel é ${a.ownership==='alugado'?'alugado':'próprio'} e minha conta de luz é de ${money(a.billValue)} por mês.`;
}

/** Análise de simulação para o resumo do chat — o mesmo cálculo do
 * simulador (lib/public-simulator.ts); o chat não calcula nada novo. */
export function chatSimulation(a:Required<Pick<ChatAnswers,'billValue'|'city'>> & Pick<ChatAnswers,'consumptionKwh'>):PublicSimulation{
 return simulatePublicBill({billValue:a.billValue,consumptionKwh:a.consumptionKwh,city:a.city});
}

export function chatSimulationShareText(a:Required<Pick<ChatAnswers,'billValue'>> & Pick<ChatAnswers,'name'|'city'|'consumptionKwh'>,sim:PublicSimulation):string{
 return simulationShareText({name:a.name,city:a.city,billValue:a.billValue,consumptionKwh:sim.consumptionKwh,kwp:sim.kwp,billWithSolar:sim.billWithSolar,monthlySavings:sim.monthlySavings,partial:sim.partial});
}
