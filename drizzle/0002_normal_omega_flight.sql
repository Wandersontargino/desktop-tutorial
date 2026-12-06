CREATE TABLE `intake_attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`ip_hash` text NOT NULL,
	`success` integer DEFAULT 0 NOT NULL,
	`attempted_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `intake_attempts_ip_time` ON `intake_attempts` (`ip_hash`,`attempted_at`);--> statement-breakpoint
ALTER TABLE `crm_tasks` ADD `cancelled_at` text;