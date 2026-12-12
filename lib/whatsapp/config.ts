// Configuração da integração com a WhatsApp Cloud API oficial da Meta.
// Nenhum segredo vive em código: tudo vem das variáveis de ambiente do Worker
// (wrangler secrets / vars). Ver o passo a passo em coopsun-kb/28-whatsapp-api-integracao.md.
//
// Variáveis:
// - WHATSAPP_API_ENABLED: feature flag. Só envia mensagens se for exatamente 'true'.
//   Com a flag desligada (padrão), o webhook assinado registra metadados mínimos,
//   sem enviar nada — é o estado "pronto para ligar". Sem WHATSAPP_APP_SECRET,
//   o POST do webhook responde 503 e não processa nada (falha fechada).
// - WHATSAPP_VERIFY_TOKEN: token que a Meta devolve no GET de verificação do webhook.
// - WHATSAPP_APP_SECRET: segredo do app da Meta, usado no HMAC do X-Hub-Signature-256.
// - WHATSAPP_ACCESS_TOKEN: token de acesso da Cloud API (system user, longa duração).
// - WHATSAPP_PHONE_NUMBER_ID: ID do número remetente na Cloud API.
// - WHATSAPP_WABA_ID: ID da conta WhatsApp Business (opcional; usado só em diagnóstico).
// - COOPSUN_LEAD_INTAKE_OWNER_ID: mesma conta proprietária dos leads do intake.
// - COOPSUN_HASH_SECRET: segredo do servidor para o HMAC dos hashes de telefone/IP
//   (achado 11 da auditoria de 2026-12-12; mínimo 24 caracteres). Sem ele, os
//   hashes caem para o legado sem sal (compatibilidade de transição) — ver
//   docs/SEGURANCA-INTAKE-WHATSAPP.md; configurar no deploy.
export const GRAPH_API_VERSION='v23.0';
export const GRAPH_API_BASE=`https://graph.facebook.com/${GRAPH_API_VERSION}`;

// Saudação BANT aprovada (coopsun-kb/whatsapp-business-config.md). Texto fixo:
// nunca promete preço, desconto, prazo ou economia garantida.
export const FIRST_REPLY_TEXT='Olá! 👋 Você chegou na CoopSun Energia Solar. Pra eu fazer sua simulação gratuita, me passa: seu nome, sua cidade, se a casa é própria ou alugada e o valor médio da sua conta de luz (ou uma foto da fatura). Com isso eu calculo sua conta real, com Fio B e taxas na mesa.';

export type WhatsAppConfig={
 enabled:boolean;
 verifyToken:string;
 appSecret:string;
 accessToken:string;
 phoneNumberId:string;
 wabaId:string;
 ownerId:string;
 hashSecret:string;
};
const text=(value:unknown)=>typeof value==='string'?value.trim():'';
export function readWhatsAppConfig(env:Record<string,unknown>):WhatsAppConfig{
 return {
  enabled:text(env.WHATSAPP_API_ENABLED)==='true',
  verifyToken:text(env.WHATSAPP_VERIFY_TOKEN),
  appSecret:text(env.WHATSAPP_APP_SECRET),
  accessToken:text(env.WHATSAPP_ACCESS_TOKEN),
  phoneNumberId:text(env.WHATSAPP_PHONE_NUMBER_ID),
  wabaId:text(env.WHATSAPP_WABA_ID),
  ownerId:text(env.COOPSUN_LEAD_INTAKE_OWNER_ID),
  hashSecret:text(env.COOPSUN_HASH_SECRET),
 };
}
// Pronto para enviar = flag ligada + credenciais de envio presentes. A flag sozinha
// não basta: sem token ou phone number id, o envio falha de forma estruturada.
export const canSend=(config:WhatsAppConfig)=>config.enabled&&!!config.accessToken&&!!config.phoneNumberId;
