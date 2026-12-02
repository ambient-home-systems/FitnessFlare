CREATE TABLE `water_containers` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`name` text NOT NULL,
	`volume_ml` real NOT NULL,
	`hydration_factor` real DEFAULT 1 NOT NULL,
	`sort` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_water_containers_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `water_containers_member_idx` ON `water_containers` (`member_id`);