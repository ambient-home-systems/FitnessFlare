CREATE TABLE `password_resets` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`made_by_member_id` text,
	`created_at` text NOT NULL,
	CONSTRAINT `fk_password_resets_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_password_resets_made_by_member_id_members_id_fk` FOREIGN KEY (`made_by_member_id`) REFERENCES `members`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE INDEX `password_resets_member_idx` ON `password_resets` (`member_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `password_resets_made_by_idx` ON `password_resets` (`made_by_member_id`);