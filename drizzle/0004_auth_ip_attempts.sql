CREATE TABLE `auth_ip_attempts` (
	`ip_hash` text PRIMARY KEY NOT NULL,
	`failures` integer NOT NULL DEFAULT 0,
	`window_start` integer NOT NULL,
	`locked_until` integer NOT NULL DEFAULT 0,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `auth_ip_attempts_updated_at` ON `auth_ip_attempts` (`updated_at`);
