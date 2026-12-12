// Verificação do webhook da Meta e utilitários criptográficos.
// Funções puras (Web Crypto, disponível em Workers e em Node 22) para serem
// testáveis fora do runtime do Worker.
const encoder=new TextEncoder();
export const toHex=(bytes:Uint8Array)=>Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');
// Comparação em tempo constante para tokens e assinaturas (mesmo padrão de lib/admin-pin.ts).
export function equalText(a:string,b:string){
 if(a.length!==b.length)return false;
 let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
 return diff===0;
}
export async function sha256Hex(value:string){return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value))));}
// O wa_id (telefone) nunca é gravado em claro nos registros de eventos: só o hash,
// suficiente para correlacionar eventos da mesma conversa sem expor o número.
//
// Transição do achado 11 da auditoria de 2026-12-12 (hash sem sal secreto):
// - Com segredo do servidor (COOPSUN_HASH_SECRET, mínimo 24 caracteres),
//   o hash é HMAC-SHA-256 e sai com o prefixo 'hmac:'.
// - Sem segredo (ou segredo curto), mantém o SHA-256 legado com prefixo
//   público, para não quebrar o intake nem o webhook durante a transição.
//   Hashes legados continuam válidos para correlação e somem com o expurgo
//   de retenção (90 dias, lib/retention.ts); o segredo deve ser configurado
//   no deploy (docs/SEGURANCA-INTAKE-WHATSAPP.md).
export const hashWaId=(waId:string,secret?:string)=>validHashSecret(secret)
 ?hmacSha256Hex(secret as string,`whatsapp-wa-id:${waId}`).then(hex=>`hmac:${hex}`)
 :sha256Hex(`whatsapp-wa-id:${waId}`);
export const validHashSecret=(secret:unknown):secret is string=>typeof secret==='string'&&secret.length>=24;
export async function hmacSha256Hex(secret:string,body:string){
 const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return toHex(new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode(body))));
}
// GET de verificação da Meta: hub.mode=subscribe + hub.verify_token confere ->
// devolve hub.challenge. Token errado ou modo inesperado -> não verificado.
export function verifyWebhookSubscription(params:URLSearchParams,expectedToken:string):{ok:true;challenge:string}|{ok:false}{
 if(!expectedToken)return {ok:false};
 if(params.get('hub.mode')!=='subscribe')return {ok:false};
 const provided=params.get('hub.verify_token')||'';
 if(!provided||!equalText(provided,expectedToken))return {ok:false};
 const challenge=params.get('hub.challenge');
 if(challenge===null)return {ok:false};
 return {ok:true,challenge};
}
// POST: X-Hub-Signature-256 no formato "sha256=<hex do HMAC-SHA256 do corpo bruto>".
// O HMAC é calculado sobre o corpo exatamente como recebido (antes de qualquer parse).
export async function verifySignature(rawBody:string,signatureHeader:string|null,appSecret:string):Promise<boolean>{
 if(!appSecret||!signatureHeader)return false;
 const provided=signatureHeader.startsWith('sha256=')?signatureHeader.slice('sha256='.length).trim().toLowerCase():'';
 if(!/^[a-f0-9]{64}$/.test(provided))return false;
 return equalText(provided,await hmacSha256Hex(appSecret,rawBody));
}
