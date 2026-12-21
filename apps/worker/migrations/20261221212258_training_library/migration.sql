CREATE TABLE `exercise_settings` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`exercise_ref` text NOT NULL,
	`starred` integer DEFAULT false NOT NULL,
	`rest_seconds` integer,
	`step_kg` real,
	`records` text,
	`note` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_exercise_settings_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `exercises` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`visibility` text DEFAULT 'household' NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL,
	`equipment` text NOT NULL,
	`records` text NOT NULL,
	`primary_muscles` text DEFAULT '[]' NOT NULL,
	`secondary_muscles` text DEFAULT '[]' NOT NULL,
	`instructions` text DEFAULT '' NOT NULL,
	`archived` integer DEFAULT false NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_exercises_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `routines` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`name` text NOT NULL,
	`note` text,
	`items` text DEFAULT '[]' NOT NULL,
	`timer` text,
	`archived` integer DEFAULT false NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_routines_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `training_plans` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`name` text NOT NULL,
	`weeks` text NOT NULL,
	`starts_on` text NOT NULL,
	`ends_on` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_training_plans_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE UNIQUE INDEX `exercise_settings_member_ref_unique` ON `exercise_settings` (`member_id`,`exercise_ref`);--> statement-breakpoint
CREATE INDEX `exercises_member_idx` ON `exercises` (`member_id`);--> statement-breakpoint
CREATE INDEX `exercises_visibility_idx` ON `exercises` (`visibility`);--> statement-breakpoint
CREATE INDEX `routines_member_idx` ON `routines` (`member_id`);--> statement-breakpoint
CREATE INDEX `training_plans_member_starts_idx` ON `training_plans` (`member_id`,`starts_on`);