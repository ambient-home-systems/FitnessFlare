CREATE TABLE `audit_events` (
	`id` text PRIMARY KEY,
	`at` text NOT NULL,
	`actor_member_id` text NOT NULL,
	`profile_member_id` text NOT NULL,
	`table_name` text NOT NULL,
	`row_id` text NOT NULL,
	`action` text NOT NULL,
	CONSTRAINT `fk_audit_events_profile_member_id_members_id_fk` FOREIGN KEY (`profile_member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `family_grants` (
	`id` text PRIMARY KEY,
	`owner_member_id` text NOT NULL,
	`grantee_member_id` text NOT NULL,
	`permissions` text NOT NULL,
	`ends_on` text,
	`revoked_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_family_grants_owner_member_id_members_id_fk` FOREIGN KEY (`owner_member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_family_grants_grantee_member_id_members_id_fk` FOREIGN KEY (`grantee_member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `idempotency_keys` (
	`member_id` text NOT NULL,
	`key` text NOT NULL,
	`route` text NOT NULL,
	`status` integer NOT NULL,
	`body` text NOT NULL,
	`created_at` text NOT NULL,
	CONSTRAINT `idempotency_keys_pk` PRIMARY KEY(`member_id`, `key`),
	CONSTRAINT `fk_idempotency_keys_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `water_entries` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`local_date` text NOT NULL,
	`amount_ml` real NOT NULL,
	`container_id` text,
	`logged_at` text NOT NULL,
	`created_by_member_id` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_water_entries_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_water_entries_created_by_member_id_members_id_fk` FOREIGN KEY (`created_by_member_id`) REFERENCES `members`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE INDEX `audit_events_profile_at_idx` ON `audit_events` (`profile_member_id`,`at`);--> statement-breakpoint
CREATE UNIQUE INDEX `family_grants_owner_grantee_unique` ON `family_grants` (`owner_member_id`,`grantee_member_id`);--> statement-breakpoint
CREATE INDEX `family_grants_grantee_idx` ON `family_grants` (`grantee_member_id`);--> statement-breakpoint
CREATE INDEX `water_entries_member_date_idx` ON `water_entries` (`member_id`,`local_date`);