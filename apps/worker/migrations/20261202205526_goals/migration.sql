CREATE TABLE `calculation_settings` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`effective_from` text NOT NULL,
	`settings` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_calculation_settings_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `custom_nutrients` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`name` text NOT NULL,
	`unit` text NOT NULL,
	`sort` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_custom_nutrients_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `goal_presets` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`preset_id` text NOT NULL,
	`effective_from` text NOT NULL,
	`name` text NOT NULL,
	`energy_kcal` real,
	`macro_mode` text NOT NULL,
	`protein` real NOT NULL,
	`carbs` real NOT NULL,
	`fat` real NOT NULL,
	`nutrients` text DEFAULT '[]' NOT NULL,
	`water_ml` real,
	`deleted` integer DEFAULT false NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_goal_presets_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `goal_sets` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`effective_from` text NOT NULL,
	`for_date` text,
	`energy_kcal` real,
	`macro_mode` text NOT NULL,
	`protein` real NOT NULL,
	`carbs` real NOT NULL,
	`fat` real NOT NULL,
	`nutrients` text DEFAULT '[]' NOT NULL,
	`water_ml` real,
	`preset_id` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_goal_sets_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `weekly_goal_plans` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`effective_from` text NOT NULL,
	`start_date` text NOT NULL,
	`days` text NOT NULL,
	`active` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_weekly_goal_plans_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `calculation_settings_member_from_idx` ON `calculation_settings` (`member_id`,`effective_from`);--> statement-breakpoint
CREATE INDEX `custom_nutrients_member_idx` ON `custom_nutrients` (`member_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `goal_presets_member_preset_from_unique` ON `goal_presets` (`member_id`,`preset_id`,`effective_from`);--> statement-breakpoint
CREATE INDEX `goal_sets_member_from_idx` ON `goal_sets` (`member_id`,`effective_from`);--> statement-breakpoint
CREATE UNIQUE INDEX `goal_sets_member_day_unique` ON `goal_sets` (`member_id`,`for_date`) WHERE "goal_sets"."for_date" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `weekly_goal_plans_member_from_idx` ON `weekly_goal_plans` (`member_id`,`effective_from`);