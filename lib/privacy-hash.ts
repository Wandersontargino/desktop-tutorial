// Hashes de identificadores (telefone, IP) com segredo do servidor.
//
// Achado 11 da auditoria de 2026-12-12: SHA-256 com prefixo público deixa
// telefones brasileiros e IPv4 enumeráveis offline se o banco vazar. O
// segredo é COOPSUN_HASH_SECRET (mínimo 24 caracteres, só no ambiente do
// servidor, nunca em código). Com ele, o hash é HMAC-SHA-256 com o prefixo
// 'hmac:'; sem ele (ou segredo curto), cai para o hash legado sem sal, para
// não quebrar o intake nem o webhook durante a transição — hashes legados
// continuam válidos e somem com o expurgo de retenção (90 dias).
// O segredo ausente NÃO fecha o intake/webhook: fechar travaria leads
// legítimos do simulador/quiz se o operador esquecesse a variável no deploy.
// A correção só está completa com o segredo configurado (deploy checklist).
import {hmacSha256Hex,sha256Hex,validHashSecret} from './whatsapp/signature.ts';

export const hashIp=(ip:string,secret?:string)=>validHashSecret(secret)
 ?hmacSha256Hex(secret as string,`intake-ip:${ip}`).then(hex=>`hmac:${hex}`)
 :sha256Hex(`intake-ip:${ip}`);
