CREATE TABLE `diary_entries` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`local_date` text NOT NULL,
	`meal_type_id` text NOT NULL,
	`sort` integer NOT NULL,
	`food_id` text,
	`portion_id` text,
	`meal_log_id` text,
	`quantity` real NOT NULL,
	`unit_label` text NOT NULL,
	`factor` real NOT NULL,
	`name` text NOT NULL,
	`brand` text,
	`basis` text NOT NULL,
	`energy_kcal` real NOT NULL,
	`protein_g` real,
	`carbs_g` real,
	`fat_g` real,
	`note` text,
	`logged_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_diary_entries_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_diary_entries_meal_type_id_meal_types_id_fk` FOREIGN KEY (`meal_type_id`) REFERENCES `meal_types`(`id`),
	CONSTRAINT `fk_diary_entries_food_id_foods_id_fk` FOREIGN KEY (`food_id`) REFERENCES `foods`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `favorites` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`food_id` text NOT NULL,
	`created_at` text NOT NULL,
	CONSTRAINT `fk_favorites_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_favorites_food_id_foods_id_fk` FOREIGN KEY (`food_id`) REFERENCES `foods`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `foods` (
	`id` text PRIMARY KEY,
	`owner_member_id` text NOT NULL,
	`name` text NOT NULL,
	`brand` text,
	`barcode` text,
	`source` text NOT NULL,
	`source_id` text,
	`visibility` text DEFAULT 'household' NOT NULL,
	`basis_amount` real NOT NULL,
	`basis_unit` text NOT NULL,
	`basis_label` text,
	`energy_kcal` real NOT NULL,
	`protein_g` real,
	`carbs_g` real,
	`fat_g` real,
	`nutrients` text DEFAULT '{}' NOT NULL,
	`portions` text DEFAULT '[]' NOT NULL,
	`notes` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_foods_owner_member_id_members_id_fk` FOREIGN KEY (`owner_member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `meal_types` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`name` text NOT NULL,
	`system_key` text,
	`default_time` text,
	`sort` integer NOT NULL,
	`hidden` integer DEFAULT false NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_meal_types_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `member_settings` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`settings` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_member_settings_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `profiles` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`effective_from` text NOT NULL,
	`birth_date` text,
	`sex` text,
	`height_cm` real,
	`goal_weight_kg` real,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_profiles_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `weight_entries` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`local_date` text NOT NULL,
	`weight_kg` real NOT NULL,
	`logged_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_weight_entries_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `diary_entries_member_date_idx` ON `diary_entries` (`member_id`,`local_date`);--> statement-breakpoint
CREATE INDEX `diary_entries_meal_type_idx` ON `diary_entries` (`meal_type_id`);--> statement-breakpoint
CREATE INDEX `diary_entries_food_idx` ON `diary_entries` (`food_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `favorites_member_food_unique` ON `favorites` (`member_id`,`food_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `foods_owner_source_unique` ON `foods` (`owner_member_id`,`source`,`source_id`);--> statement-breakpoint
CREATE INDEX `foods_owner_barcode_idx` ON `foods` (`owner_member_id`,`barcode`);--> statement-breakpoint
CREATE INDEX `foods_barcode_idx` ON `foods` (`barcode`);--> statement-breakpoint
CREATE INDEX `foods_visibility_idx` ON `foods` (`visibility`);--> statement-breakpoint
CREATE UNIQUE INDEX `meal_types_member_system_unique` ON `meal_types` (`member_id`,`system_key`) WHERE "meal_types"."system_key" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `member_settings_member_idx` ON `member_settings` (`member_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `profiles_member_from_idx` ON `profiles` (`member_id`,`effective_from`);--> statement-breakpoint
CREATE UNIQUE INDEX `weight_entries_member_date_unique` ON `weight_entries` (`member_id`,`local_date`);