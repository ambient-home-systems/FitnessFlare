CREATE TABLE `workout_exercises` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`workout_id` text NOT NULL,
	`sort` integer NOT NULL,
	`exercise_ref` text NOT NULL,
	`name` text NOT NULL,
	`records` text NOT NULL,
	`superset` text,
	`note` text,
	`rev` integer NOT NULL,
	`deleted_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_workout_exercises_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_workout_exercises_workout_id_workouts_id_fk` FOREIGN KEY (`workout_id`) REFERENCES `workouts`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `workout_sets` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`workout_id` text NOT NULL,
	`workout_exercise_id` text NOT NULL,
	`exercise_ref` text NOT NULL,
	`local_date` text NOT NULL,
	`sort` integer NOT NULL,
	`kind` text NOT NULL,
	`weight_kg` real,
	`reps` integer,
	`duration_s` real,
	`distance_m` real,
	`effort` integer,
	`done_at` text,
	`rev` integer NOT NULL,
	`deleted_at` text,
	`import_job_id` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_workout_sets_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_workout_sets_workout_id_workouts_id_fk` FOREIGN KEY (`workout_id`) REFERENCES `workouts`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_workout_sets_workout_exercise_id_workout_exercises_id_fk` FOREIGN KEY (`workout_exercise_id`) REFERENCES `workout_exercises`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `workouts` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`local_date` text NOT NULL,
	`started_at` text NOT NULL,
	`ended_at` text,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`routine_id` text,
	`result` text,
	`note` text,
	`sets_done` integer DEFAULT 0 NOT NULL,
	`volume_kg` real DEFAULT 0 NOT NULL,
	`duration_s` real,
	`rev` integer NOT NULL,
	`deleted_at` text,
	`import_job_id` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_workouts_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `workout_exercises_member_workout_idx` ON `workout_exercises` (`member_id`,`workout_id`);--> statement-breakpoint
CREATE INDEX `workout_sets_member_ref_date_idx` ON `workout_sets` (`member_id`,`exercise_ref`,`local_date`);--> statement-breakpoint
CREATE INDEX `workout_sets_member_workout_idx` ON `workout_sets` (`member_id`,`workout_id`);--> statement-breakpoint
CREATE INDEX `workout_sets_member_import_idx` ON `workout_sets` (`member_id`,`import_job_id`);--> statement-breakpoint
CREATE INDEX `workouts_member_date_idx` ON `workouts` (`member_id`,`local_date`);--> statement-breakpoint
CREATE INDEX `workouts_member_import_idx` ON `workouts` (`member_id`,`import_job_id`);