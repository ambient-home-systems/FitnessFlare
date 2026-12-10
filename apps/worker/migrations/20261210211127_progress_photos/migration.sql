CREATE TABLE `progress_photos` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`local_date` text NOT NULL,
	`pose` text NOT NULL,
	`asset_id` text NOT NULL,
	`display_asset_id` text,
	`thumb_asset_id` text,
	`width` integer,
	`height` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_progress_photos_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_progress_photos_asset_id_assets_id_fk` FOREIGN KEY (`asset_id`) REFERENCES `assets`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_progress_photos_display_asset_id_assets_id_fk` FOREIGN KEY (`display_asset_id`) REFERENCES `assets`(`id`) ON DELETE SET NULL,
	CONSTRAINT `fk_progress_photos_thumb_asset_id_assets_id_fk` FOREIGN KEY (`thumb_asset_id`) REFERENCES `assets`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `progress_photos_member_day_pose_unique` ON `progress_photos` (`member_id`,`local_date`,`pose`);--> statement-breakpoint
CREATE UNIQUE INDEX `progress_photos_asset_unique` ON `progress_photos` (`asset_id`);