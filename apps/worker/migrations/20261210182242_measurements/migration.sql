CREATE TABLE `measurement_categories` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`name` text NOT NULL,
	`unit` text NOT NULL,
	`value_type` text NOT NULL,
	`per_day` text NOT NULL,
	`sort` integer NOT NULL,
	`archived` integer DEFAULT false NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_measurement_categories_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `measurements` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`local_date` text NOT NULL,
	`local_time` text,
	`kind` text NOT NULL,
	`value` real,
	`value2` real,
	`text` text,
	`method` text,
	`note` text,
	`once_key` text,
	`import_job_id` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_measurements_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `measurement_categories_member_idx` ON `measurement_categories` (`member_id`);--> statement-breakpoint
CREATE INDEX `measurements_member_kind_date_idx` ON `measurements` (`member_id`,`kind`,`local_date`);--> statement-breakpoint
CREATE UNIQUE INDEX `measurements_member_date_once_unique` ON `measurements` (`member_id`,`local_date`,`once_key`);