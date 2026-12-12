CREATE TABLE `lead_replay_alerts` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`external_id` text NOT NULL,
	`source` text NOT NULL,
	`expected_summary` text NOT NULL,
	`received_summary` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `lead_replay_alerts_owner_created` ON `lead_replay_alerts` (`owner_id`, `created_at`);
