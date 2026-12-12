import { sqliteTable, text, integer, real, index, uniqueIndex } from 'drizzle-orm/sqlite-core';
export const records = sqliteTable('solar_records', {
 id:text('id').primaryKey(),ownerId:text('owner_id').notNull(),kind:text('kind').notNull(),
 payload:text('payload').notNull(),revision:integer('revision').notNull().default(1),
 createdAt:text('created_at').notNull(),updatedAt:text('updated_at').notNull(),
},t=>[index('records_owner_kind').on(t.ownerId,t.kind)]);

// Leads recebidos pela rota autenticada de entrada (simulador, quiz, Direct, manual).
// external_id é a chave de idempotência do sistema de origem; nulo quando a origem não informa.
export const leadIntakes = sqliteTable('lead_intakes', {
 id:text('id').primaryKey(),ownerId:text('owner_id').notNull(),externalId:text('external_id'),
 source:text('source').notNull(),payload:text('payload').notNull(),
 clientId:text('client_id').notNull(),proposalId:text('proposal_id').notNull(),
 createdAt:text('created_at').notNull(),
},t=>[uniqueIndex('lead_intakes_owner_external').on(t.ownerId,t.externalId),index('lead_intakes_owner_created').on(t.ownerId,t.createdAt)]);

// Link público somente-leitura de uma proposta. Guardamos apenas o hash SHA-256 do token;
// o token em claro é exibido uma única vez ao operador, na criação/regeneração.
export const proposalShares = sqliteTable('proposal_shares', {
 id:text('id').primaryKey(),ownerId:text('owner_id').notNull(),proposalId:text('proposal_id').notNull(),
 tokenHash:text('token_hash').notNull(),enabled:integer('enabled').notNull().default(1),
 expiresAt:text('expires_at'),viewCount:integer('view_count').notNull().default(0),lastViewedAt:text('last_viewed_at'),
 createdAt:text('created_at').notNull(),updatedAt:text('updated_at').notNull(),
 // Data de emissão imutável do link (achado 14): fixada na criação/regeneração/
 // reativação; aberturas nunca a atualizam. Linhas antigas herdam created_at.
 issuedAt:text('issued_at'),
},t=>[uniqueIndex('proposal_shares_token_hash').on(t.tokenHash),uniqueIndex('proposal_shares_owner_proposal').on(t.ownerId,t.proposalId)]);

// Registro de cada abertura do link público (sem dados pessoais do visitante).
export const proposalViews = sqliteTable('proposal_views', {
 id:text('id').primaryKey(),shareId:text('share_id').notNull(),proposalId:text('proposal_id').notNull(),
 viewedAt:text('viewed_at').notNull(),
},t=>[index('proposal_views_share').on(t.shareId,t.viewedAt)]);

// Tarefas do funil CRM. source_key identifica tarefas automáticas (follow-ups) e garante
// idempotência: a mesma chave nunca gera duas tarefas para a mesma conta.
export const crmTasks = sqliteTable('crm_tasks', {
 id:text('id').primaryKey(),ownerId:text('owner_id').notNull(),proposalId:text('proposal_id').notNull(),
 clientId:text('client_id'),title:text('title').notNull(),dueAt:text('due_at').notNull(),
 completedAt:text('completed_at'),cancelledAt:text('cancelled_at'),sourceKey:text('source_key'),
 createdAt:text('created_at').notNull(),updatedAt:text('updated_at').notNull(),
},t=>[uniqueIndex('crm_tasks_owner_source').on(t.ownerId,t.sourceKey),index('crm_tasks_owner_due').on(t.ownerId,t.dueAt),index('crm_tasks_owner_proposal').on(t.ownerId,t.proposalId)]);

// Tentativas de autenticação da entrada de leads (hash do IP, sem IP em claro),
// para bloqueio temporário após falhas repetidas.
export const intakeAttempts = sqliteTable('intake_attempts', {
 id:text('id').primaryKey(),ipHash:text('ip_hash').notNull(),success:integer('success').notNull().default(0),
 attemptedAt:text('attempted_at').notNull(),
},t=>[index('intake_attempts_ip_time').on(t.ipHash,t.attemptedAt)]);

// Alertas de replay divergente do intake (achado 9 da auditoria de 2026-12-12):
// o mesmo externalId chegou com dados diferentes (outro cliente/valor) — sinal
// de pré-registro ou reenvio errado. O lead original não é descartado em
// silêncio: o replay devolve replayDivergent:true e o alerta fica aqui para
// conferência do dono. Retenção de 90 dias (lib/retention.ts).
export const leadReplayAlerts = sqliteTable('lead_replay_alerts', {
 id:text('id').primaryKey(),ownerId:text('owner_id').notNull(),externalId:text('external_id').notNull(),
 source:text('source').notNull(),expectedSummary:text('expected_summary').notNull(),
 receivedSummary:text('received_summary').notNull(),createdAt:text('created_at').notNull(),
},t=>[index('lead_replay_alerts_owner_created').on(t.ownerId,t.createdAt)]);

// WhatsApp Cloud API (integração pronta para ligar; flag WHATSAPP_API_ENABLED).
// whatsapp_events guarda só metadados (hash do wa_id, nunca número em claro
// nem texto de mensagem). Conversas só existem para contatos comerciais.
export const whatsappEvents = sqliteTable('whatsapp_events', {
 id:text('id').primaryKey(),wamid:text('wamid').notNull(),waIdHash:text('wa_id_hash').notNull(),
 eventType:text('event_type').notNull(),messageType:text('message_type').notNull(),
 decision:text('decision').notNull(),reason:text('reason').notNull(),
 eventAt:text('event_at').notNull(),receivedAt:text('received_at').notNull(),
},t=>[uniqueIndex('whatsapp_events_wamid').on(t.wamid),index('whatsapp_events_received').on(t.receivedAt),index('whatsapp_events_wa_hash').on(t.waIdHash,t.receivedAt)]);

export const whatsappConversations = sqliteTable('whatsapp_conversations', {
 waId:text('wa_id').primaryKey(),waIdHash:text('wa_id_hash').notNull(),
 state:text('state').notNull().default('aguardando_dados'),greetedAt:text('greeted_at'),
 leadId:text('lead_id'),clientId:text('client_id'),proposalId:text('proposal_id'),
 collectedName:text('collected_name'),collectedCity:text('collected_city'),
 collectedBillValue:real('collected_bill_value'),collectedHomeOwnership:text('collected_home_ownership'),
 firstSeenAt:text('first_seen_at').notNull(),lastSeenAt:text('last_seen_at').notNull(),updatedAt:text('updated_at').notNull(),
},t=>[index('whatsapp_conversations_state').on(t.state,t.updatedAt)]);

export const whatsappOutbound = sqliteTable('whatsapp_outbound', {
 id:text('id').primaryKey(),waId:text('wa_id').notNull(),kind:text('kind').notNull(),
 templateName:text('template_name'),providerMessageId:text('provider_message_id'),
 status:text('status').notNull(),error:text('error'),createdAt:text('created_at').notNull(),
},t=>[index('whatsapp_outbound_wa').on(t.waId,t.createdAt)]);

// Cache de estimativas PVGIS (TTL de 180 dias aplicado na leitura).
export const pvgisCache = sqliteTable('pvgis_cache', {
 cacheKey:text('cache_key').primaryKey(),lat:real('lat').notNull(),lon:real('lon').notNull(),
 peakpower:real('peakpower').notNull(),payload:text('payload').notNull(),fetchedAt:text('fetched_at').notNull(),
},t=>[index('pvgis_cache_fetched_at').on(t.fetchedAt)]);

// Conferências de tarifa ANEEL do job mensal. Divergência gera alerta para
// conferência humana; o parâmetro adotado nunca muda por esta tabela.
export const aneelAlerts = sqliteTable('aneel_alerts', {
 id:text('id').primaryKey(),checkedAt:text('checked_at').notNull(),agent:text('agent').notNull(),
 divergente:integer('divergente').notNull().default(0),detalhes:text('detalhes').notNull(),
 fonte:text('fonte').notNull(),createdAt:text('created_at').notNull(),
},t=>[index('aneel_alerts_checked_at').on(t.checkedAt)]);

// Tentativas de login/desbloqueio por IP (hash do IP, nunca o IP em claro),
// para o limite por IP somado ao bloqueio global do PIN. Janela e bloqueio
// em milissegundos desde a época; linhas paradas são expurgadas no uso.
export const authIpAttempts = sqliteTable('auth_ip_attempts', {
 ipHash:text('ip_hash').primaryKey(),failures:integer('failures').notNull().default(0),
 windowStart:integer('window_start').notNull(),lockedUntil:integer('locked_until').notNull().default(0),
 updatedAt:integer('updated_at').notNull(),
},t=>[index('auth_ip_attempts_updated_at').on(t.updatedAt)]);

// Eventos de segurança do acesso do dono (achados 5 e 7, auditoria
// 2026-12-12): bloqueio por tentativas, desbloqueio de emergência,
// recuperação por bootstrap, troca de credencial e revogação de sessões.
// Só o tipo do evento, uma descrição genérica e o hash do IP (nunca IP em
// claro, PIN, segredo ou dado de cliente). Retenção de 90 dias, expurgada
// na gravação. O dono vê os eventos recentes em Configurações.
export const authAuditEvents = sqliteTable('auth_audit_events', {
 id:text('id').primaryKey(),ownerId:text('owner_id').notNull(),
 kind:text('kind').notNull(),detail:text('detail').notNull(),
 ipHash:text('ip_hash'),createdAt:text('created_at').notNull(),
},t=>[index('auth_audit_events_owner_created').on(t.ownerId,t.createdAt)]);
