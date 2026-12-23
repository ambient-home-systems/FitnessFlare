CREATE TABLE `activities` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`local_date` text NOT NULL,
	`started_at` text NOT NULL,
	`ended_at` text NOT NULL,
	`sport` text NOT NULL,
	`name` text,
	`source` text NOT NULL,
	`file_asset_id` text,
	`track_asset_id` text,
	`display_asset_id` text,
	`file_sha256` text,
	`has_places` integer DEFAULT false NOT NULL,
	`distance_m` real,
	`moving_s` real NOT NULL,
	`elapsed_s` real NOT NULL,
	`ascent_m` real,
	`descent_m` real,
	`avg_hr` real,
	`max_hr` real,
	`avg_cadence` real,
	`avg_power` real,
	`energy_kcal` real,
	`energy_source` text NOT NULL,
	`device_kcal` real,
	`laps` text DEFAULT '[]' NOT NULL,
	`splits` text,
	`zone_seconds` text,
	`weather` text,
	`shoe_id` text,
	`test_kind` text,
	`note` text,
	`import_job_id` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_activities_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_activities_file_asset_id_assets_id_fk` FOREIGN KEY (`file_asset_id`) REFERENCES `assets`(`id`) ON DELETE SET NULL,
	CONSTRAINT `fk_activities_track_asset_id_assets_id_fk` FOREIGN KEY (`track_asset_id`) REFERENCES `assets`(`id`) ON DELETE SET NULL,
	CONSTRAINT `fk_activities_display_asset_id_assets_id_fk` FOREIGN KEY (`display_asset_id`) REFERENCES `assets`(`id`) ON DELETE SET NULL,
	CONSTRAINT `fk_activities_shoe_id_shoes_id_fk` FOREIGN KEY (`shoe_id`) REFERENCES `shoes`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `shoes` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`name` text NOT NULL,
	`started_on` text NOT NULL,
	`retired_on` text,
	`start_distance_m` real DEFAULT 0 NOT NULL,
	`target_distance_m` real,
	`usual` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_shoes_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE UNIQUE INDEX `activities_member_file_unique` ON `activities` (`member_id`,`file_sha256`);--> statement-breakpoint
CREATE INDEX `activities_member_date_idx` ON `activities` (`member_id`,`local_date`);--> statement-breakpoint
CREATE INDEX `activities_member_shoe_idx` ON `activities` (`member_id`,`shoe_id`);--> statement-breakpoint
CREATE INDEX `shoes_member_idx` ON `shoes` (`member_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `shoes_member_usual_unique` ON `shoes` (`member_id`,`usual`) WHERE "shoes"."usual" IS NOT NULL;