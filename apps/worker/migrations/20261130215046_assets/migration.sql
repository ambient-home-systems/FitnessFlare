CREATE TABLE `assets` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`kind` text NOT NULL,
	`content_type` text,
	`bytes` integer NOT NULL,
	`sha256` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_assets_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `assets_member_idx` ON `assets` (`member_id`);