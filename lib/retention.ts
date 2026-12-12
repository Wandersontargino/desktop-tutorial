// Retenção e expurgo de metadados (achados 8 e 11 da auditoria de 2026-12-12).
//
// Política: metadados de mensagens do WhatsApp, tentativas de intake,
// aberturas de proposta e alertas de replay vivem 90 dias e são expurgados.
// Não toca em leads, clientes nem propostas (dados de negócio, sem expurgo
// automático). O expurgo é oportunista e melhor-esforço: roda nas rotas de
// intake e webhook e nunca derruba a requisição; cada tabela é limpa de
// forma independente, para um banco sem a tabela nova não falhar.
import type {ImportDB} from './bill-import-server.ts';

export const RETENTION_DAYS=90;
export const retentionCutoff=(now=new Date())=>new Date(now.getTime()-RETENTION_DAYS*24*60*60*1000).toISOString();
const TABLES:{table:string;column:string}[]=[
 {table:'intake_attempts',column:'attempted_at'},
 {table:'whatsapp_events',column:'received_at'},
 {table:'whatsapp_outbound',column:'created_at'},
 {table:'proposal_views',column:'viewed_at'},
 {table:'lead_replay_alerts',column:'created_at'},
];
export async function purgeExpiredData(db:ImportDB,now=new Date()):Promise<void>{
 const cutoff=retentionCutoff(now);
 for(const {table,column} of TABLES){
  try{
   await db.prepare(`DELETE FROM ${table} WHERE ${column}<?`).bind(cutoff).all();
  }catch{/* tabela ausente (banco pré-migration) ou erro: o expurgo não bloqueia nada */}
 }
}
