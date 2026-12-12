CREATE TABLE `auth_audit_events` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`kind` text NOT NULL,
	`detail` text NOT NULL,
	`ip_hash` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `auth_audit_events_owner_created` ON `auth_audit_events` (`owner_id`, `created_at`);
