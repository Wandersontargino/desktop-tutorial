ALTER TABLE `proposal_shares` ADD COLUMN `issued_at` text;
--> statement-breakpoint
UPDATE `proposal_shares` SET `issued_at` = `created_at` WHERE `issued_at` IS NULL;
