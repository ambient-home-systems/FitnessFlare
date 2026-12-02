CREATE TABLE `meal_favorites` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`meal_id` text NOT NULL,
	`created_at` text NOT NULL,
	CONSTRAINT `fk_meal_favorites_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_meal_favorites_meal_id_meals_id_fk` FOREIGN KEY (`meal_id`) REFERENCES `meals`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `meals` (
	`id` text PRIMARY KEY,
	`owner_member_id` text NOT NULL,
	`name` text NOT NULL,
	`notes` text,
	`visibility` text DEFAULT 'household' NOT NULL,
	`items` text DEFAULT '[]' NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_meals_owner_member_id_members_id_fk` FOREIGN KEY (`owner_member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE `diary_entries` ADD `meal_id` text REFERENCES meals(id) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE `diary_entries` ADD `meal_name` text;--> statement-breakpoint
ALTER TABLE `diary_entries` ADD `meal_servings` real;--> statement-breakpoint
CREATE UNIQUE INDEX `meal_favorites_member_meal_unique` ON `meal_favorites` (`member_id`,`meal_id`);--> statement-breakpoint
CREATE INDEX `meals_owner_idx` ON `meals` (`owner_member_id`);--> statement-breakpoint
CREATE INDEX `meals_visibility_idx` ON `meals` (`visibility`);