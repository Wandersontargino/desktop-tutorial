// Tokens de intake por origem (achado 9 da auditoria de 2026-12-12).
//
// Antes havia um único token compartilhado e a origem era autodeclarada:
// quem tinha o token declarava qualquer `source` e podia pré-registrar o
// identificador externo de um lead futuro, fazendo a idempotência descartar
// o lead real. Agora cada origem pode ter o seu token, vinculado à origem:
//
// - COOPSUN_LEAD_INTAKE_TOKEN (legado, compartilhado): vale para qualquer
//   origem — compatibilidade de transição, até o chamador (simulador/quiz,
//   fora deste repositório) migrar para o token da própria origem.
// - COOPSUN_LEAD_INTAKE_TOKEN_SIMULADOR / _QUIZ / _DIRECT / _MANUAL:
//   valem só para a origem do nome; origem divergente é recusada (401).
//
// A origem 'whatsapp' é interna (o webhook cria o lead direto, sem passar
// pela rota HTTP), por isso não tem token próprio aqui. A validação da
// origem contra a lista permitida já existe no schema (leadIntakeSchema);
// aqui se vincula o token à origem. Rotação: gerar o token novo, configurar
// a variável da origem, atualizar o chamador e só então remover o legado —
// ver docs/SEGURANCA-INTAKE-WHATSAPP.md. Nenhum valor de segredo é exposto.
import {secretMatches} from './admin-pin.ts';
import type {LeadSource} from './solar.ts';

export const INTAKE_TOKEN_SCOPES=['simulador','quiz','direct','manual'] as const;
export type IntakeTokenScope='legacy'|LeadSource;
const ENV_BY_SCOPE:Record<string,string>={
 simulador:'COOPSUN_LEAD_INTAKE_TOKEN_SIMULADOR',
 quiz:'COOPSUN_LEAD_INTAKE_TOKEN_QUIZ',
 direct:'COOPSUN_LEAD_INTAKE_TOKEN_DIRECT',
 manual:'COOPSUN_LEAD_INTAKE_TOKEN_MANUAL',
};
export async function resolveIntakeToken(provided:unknown,env:Record<string,unknown>):Promise<{scope:IntakeTokenScope|null}>{
 if(typeof provided!=='string'||!provided)return {scope:null};
 for(const scope of INTAKE_TOKEN_SCOPES){
  if(await secretMatches(provided,env[ENV_BY_SCOPE[scope]]))return {scope};
 }
 if(await secretMatches(provided,env.COOPSUN_LEAD_INTAKE_TOKEN))return {scope:'legacy'};
 return {scope:null};
}
export const tokenScopeAllowsSource=(scope:IntakeTokenScope|null,source:LeadSource):boolean=>{
 if(!scope)return false;
 if(scope==='legacy')return true;
 return scope===source;
};
