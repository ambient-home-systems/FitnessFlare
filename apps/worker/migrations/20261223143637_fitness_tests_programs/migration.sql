CREATE TABLE `fitness_tests` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`local_date` text NOT NULL,
	`kind` text NOT NULL,
	`value` real NOT NULL,
	`activity_id` text,
	`exercise_ref` text,
	`note` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_fitness_tests_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_fitness_tests_activity_id_activities_id_fk` FOREIGN KEY (`activity_id`) REFERENCES `activities`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `program_enrolments` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`program` text NOT NULL,
	`starts_on` text NOT NULL,
	`weekdays` text NOT NULL,
	`done` text DEFAULT '{}' NOT NULL,
	`ended_on` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_program_enrolments_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `fitness_tests_member_kind_date_idx` ON `fitness_tests` (`member_id`,`kind`,`local_date`);--> statement-breakpoint
CREATE INDEX `fitness_tests_member_activity_idx` ON `fitness_tests` (`member_id`,`activity_id`);--> statement-breakpoint
CREATE INDEX `program_enrolments_member_idx` ON `program_enrolments` (`member_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `program_enrolments_member_open_unique` ON `program_enrolments` (`member_id`) WHERE "program_enrolments"."ended_on" IS NULL;