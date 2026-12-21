CREATE TABLE `catalog_exercise_images` (
	`id` text PRIMARY KEY,
	`exercise_id` text NOT NULL,
	`source` text NOT NULL,
	`source_id` text NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL,
	`content_type` text,
	`bytes` integer,
	`sha256` text,
	`width` integer,
	`height` integer,
	`license` text NOT NULL,
	`author` text,
	`source_url` text NOT NULL,
	`seen_at` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_catalog_exercise_images_exercise_id_catalog_exercises_id_fk` FOREIGN KEY (`exercise_id`) REFERENCES `catalog_exercises`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `catalog_exercises` (
	`id` text PRIMARY KEY,
	`source` text NOT NULL,
	`source_id` text NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL,
	`equipment` text NOT NULL,
	`level` text,
	`records` text NOT NULL,
	`primary_muscles` text DEFAULT '[]' NOT NULL,
	`secondary_muscles` text DEFAULT '[]' NOT NULL,
	`instructions` text DEFAULT '[]' NOT NULL,
	`license` text NOT NULL,
	`author` text,
	`source_url` text,
	`retired` integer DEFAULT false NOT NULL,
	`seen_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `catalog_exercise_images_source_unique` ON `catalog_exercise_images` (`source`,`source_id`);--> statement-breakpoint
CREATE INDEX `catalog_exercise_images_exercise_idx` ON `catalog_exercise_images` (`exercise_id`,`sort`);--> statement-breakpoint
CREATE UNIQUE INDEX `catalog_exercises_source_unique` ON `catalog_exercises` (`source`,`source_id`);--> statement-breakpoint
CREATE INDEX `catalog_exercises_name_idx` ON `catalog_exercises` (`name`);