CREATE TABLE `crm_tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`proposal_id` text NOT NULL,
	`client_id` text,
	`title` text NOT NULL,
	`due_at` text NOT NULL,
	`completed_at` text,
	`source_key` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `crm_tasks_owner_source` ON `crm_tasks` (`owner_id`,`source_key`);--> statement-breakpoint
CREATE INDEX `crm_tasks_owner_due` ON `crm_tasks` (`owner_id`,`due_at`);--> statement-breakpoint
CREATE INDEX `crm_tasks_owner_proposal` ON `crm_tasks` (`owner_id`,`proposal_id`);--> statement-breakpoint
CREATE TABLE `lead_intakes` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`external_id` text,
	`source` text NOT NULL,
	`payload` text NOT NULL,
	`client_id` text NOT NULL,
	`proposal_id` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `lead_intakes_owner_external` ON `lead_intakes` (`owner_id`,`external_id`);--> statement-breakpoint
CREATE INDEX `lead_intakes_owner_created` ON `lead_intakes` (`owner_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `proposal_shares` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`proposal_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`enabled` integer DEFAULT 1 NOT NULL,
	`expires_at` text,
	`view_count` integer DEFAULT 0 NOT NULL,
	`last_viewed_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `proposal_shares_token_hash` ON `proposal_shares` (`token_hash`);--> statement-breakpoint
CREATE UNIQUE INDEX `proposal_shares_owner_proposal` ON `proposal_shares` (`owner_id`,`proposal_id`);--> statement-breakpoint
CREATE TABLE `proposal_views` (
	`id` text PRIMARY KEY NOT NULL,
	`share_id` text NOT NULL,
	`proposal_id` text NOT NULL,
	`viewed_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `proposal_views_share` ON `proposal_views` (`share_id`,`viewed_at`);