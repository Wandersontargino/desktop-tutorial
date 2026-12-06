import { sqliteTable, text, integer, index, uniqueIndex } from 'drizzle-orm/sqlite-core';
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
