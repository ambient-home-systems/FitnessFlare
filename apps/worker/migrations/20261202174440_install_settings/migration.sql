CREATE TABLE `install_settings` (
	`key` text PRIMARY KEY,
	`value` text NOT NULL,
	`updated_by_member_id` text,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_install_settings_updated_by_member_id_members_id_fk` FOREIGN KEY (`updated_by_member_id`) REFERENCES `members`(`id`) ON DELETE SET NULL
);
