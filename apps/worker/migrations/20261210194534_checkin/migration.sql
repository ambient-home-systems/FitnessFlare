CREATE TABLE `fasts` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`local_date` text NOT NULL,
	`started_at` text NOT NULL,
	`ended_at` text,
	`target_hours` real,
	`note` text,
	`import_job_id` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_fasts_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `mindful_sessions` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`local_date` text NOT NULL,
	`local_time` text NOT NULL,
	`minutes` real NOT NULL,
	`kind` text NOT NULL,
	`note` text,
	`import_job_id` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_mindful_sessions_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `mood_entries` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`local_date` text NOT NULL,
	`local_time` text NOT NULL,
	`mood` integer,
	`energy` integer,
	`tags` text DEFAULT '[]' NOT NULL,
	`note` text,
	`import_job_id` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_mood_entries_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `sleep_sessions` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`local_date` text NOT NULL,
	`started_at` text NOT NULL,
	`ended_at` text NOT NULL,
	`asleep_minutes` real,
	`awake_minutes` real,
	`light_minutes` real,
	`deep_minutes` real,
	`rem_minutes` real,
	`stages` text,
	`note` text,
	`import_job_id` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_sleep_sessions_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `fasts_member_date_idx` ON `fasts` (`member_id`,`local_date`);--> statement-breakpoint
CREATE UNIQUE INDEX `fasts_member_open_unique` ON `fasts` (`member_id`) WHERE "fasts"."ended_at" IS NULL;--> statement-breakpoint
CREATE INDEX `mindful_sessions_member_date_idx` ON `mindful_sessions` (`member_id`,`local_date`);--> statement-breakpoint
CREATE INDEX `mood_entries_member_date_idx` ON `mood_entries` (`member_id`,`local_date`);--> statement-breakpoint
CREATE INDEX `sleep_sessions_member_date_idx` ON `sleep_sessions` (`member_id`,`local_date`);