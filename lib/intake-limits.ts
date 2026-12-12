// Limite de intake também em sucesso (achado 8 da auditoria de 2026-12-12).
//
// O bloqueio antigo só contava token errado: com o token válido não havia
// limite de criação até o teto de 5.000 registros travar leads legítimos.
// Valores escolhidos (documentados em docs/SEGURANCA-INTAKE-WHATSAPP.md):
// - 60 criações/hora por IP: o uso legítimo é de poucos leads por dia por
//   visitante; 60/hora dá folga até para um dia de pico ou um chamador
//   server-side atrás de um único IP.
// - 200 criações/hora no total (por token): mesmo com o token vazado, levaria
//   mais de um dia de abuso contínuo no teto para chegar aos 5.000 registros,
//   tempo suficiente para rotacionar o token.
// Replays idempotentes não passam por aqui: a contagem usa as linhas de
// sucesso já gravadas em intake_attempts (1 por requisição autenticada).
// Falhas de token não contam neste limite (têm o próprio bloqueio de 10/15 min).
import type {ImportDB} from './bill-import-server.ts';

export const MAX_SUCCESS_PER_IP_PER_HOUR=60;
export const MAX_SUCCESS_GLOBAL_PER_HOUR=200;
export const SUCCESS_WINDOW_MS=60*60*1000;
export async function checkIntakeSuccessLimits(db:ImportDB,ipHash:string,now=new Date()):Promise<{allowed:true}|{allowed:false;scope:'ip'|'global'}>{
 const since=new Date(now.getTime()-SUCCESS_WINDOW_MS).toISOString();
 try{
  const perIp=await db.prepare('SELECT COUNT(*) AS n FROM intake_attempts WHERE ip_hash=? AND success=1 AND attempted_at>=?').bind(ipHash,since).first<{n:number}>();
  if((perIp?.n||0)>=MAX_SUCCESS_PER_IP_PER_HOUR)return {allowed:false,scope:'ip'};
  const global=await db.prepare('SELECT COUNT(*) AS n FROM intake_attempts WHERE success=1 AND attempted_at>=?').bind(since).first<{n:number}>();
  if((global?.n||0)>=MAX_SUCCESS_GLOBAL_PER_HOUR)return {allowed:false,scope:'global'};
 }catch{/* sem o contador, a autenticação continua obrigatória na rota */}
 return {allowed:true};
}
