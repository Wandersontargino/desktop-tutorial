CREATE TABLE `whatsapp_events` (
	`id` text PRIMARY KEY NOT NULL,
	`wamid` text NOT NULL,
	`wa_id_hash` text NOT NULL,
	`event_type` text NOT NULL,
	`message_type` text NOT NULL,
	`decision` text NOT NULL,
	`reason` text NOT NULL,
	`event_at` text NOT NULL,
	`received_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `whatsapp_events_wamid` ON `whatsapp_events` (`wamid`);--> statement-breakpoint
CREATE INDEX `whatsapp_events_received` ON `whatsapp_events` (`received_at`);--> statement-breakpoint
CREATE INDEX `whatsapp_events_wa_hash` ON `whatsapp_events` (`wa_id_hash`,`received_at`);--> statement-breakpoint
CREATE TABLE `whatsapp_conversations` (
	`wa_id` text PRIMARY KEY NOT NULL,
	`wa_id_hash` text NOT NULL,
	`state` text DEFAULT 'aguardando_dados' NOT NULL,
	`greeted_at` text,
	`lead_id` text,
	`client_id` text,
	`proposal_id` text,
	`collected_name` text,
	`collected_city` text,
	`collected_bill_value` real,
	`collected_home_ownership` text,
	`first_seen_at` text NOT NULL,
	`last_seen_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `whatsapp_conversations_state` ON `whatsapp_conversations` (`state`,`updated_at`);--> statement-breakpoint
CREATE TABLE `whatsapp_outbound` (
	`id` text PRIMARY KEY NOT NULL,
	`wa_id` text NOT NULL,
	`kind` text NOT NULL,
	`template_name` text,
	`provider_message_id` text,
	`status` text NOT NULL,
	`error` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `whatsapp_outbound_wa` ON `whatsapp_outbound` (`wa_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `pvgis_cache` (
	`cache_key` text PRIMARY KEY NOT NULL,
	`lat` real NOT NULL,
	`lon` real NOT NULL,
	`peakpower` real NOT NULL,
	`payload` text NOT NULL,
	`fetched_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `pvgis_cache_fetched_at` ON `pvgis_cache` (`fetched_at`);--> statement-breakpoint
CREATE TABLE `aneel_alerts` (
	`id` text PRIMARY KEY NOT NULL,
	`checked_at` text NOT NULL,
	`agent` text NOT NULL,
	`divergente` integer DEFAULT 0 NOT NULL,
	`detalhes` text NOT NULL,
	`fonte` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `aneel_alerts_checked_at` ON `aneel_alerts` (`checked_at`);
