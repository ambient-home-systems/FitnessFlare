ALTER TABLE `diary_entries` ADD `import_job_id` text;--> statement-breakpoint
ALTER TABLE `foods` ADD `import_job_id` text;--> statement-breakpoint
ALTER TABLE `water_entries` ADD `import_job_id` text;--> statement-breakpoint
ALTER TABLE `weight_entries` ADD `import_job_id` text;--> statement-breakpoint
CREATE INDEX `diary_entries_member_import_idx` ON `diary_entries` (`member_id`,`import_job_id`);--> statement-breakpoint
CREATE INDEX `fasts_member_import_idx` ON `fasts` (`member_id`,`import_job_id`);--> statement-breakpoint
CREATE INDEX `foods_owner_import_idx` ON `foods` (`owner_member_id`,`import_job_id`);--> statement-breakpoint
CREATE INDEX `measurements_member_import_idx` ON `measurements` (`member_id`,`import_job_id`);--> statement-breakpoint
CREATE INDEX `mindful_sessions_member_import_idx` ON `mindful_sessions` (`member_id`,`import_job_id`);--> statement-breakpoint
CREATE INDEX `mood_entries_member_import_idx` ON `mood_entries` (`member_id`,`import_job_id`);--> statement-breakpoint
CREATE INDEX `sleep_sessions_member_import_idx` ON `sleep_sessions` (`member_id`,`import_job_id`);--> statement-breakpoint
CREATE INDEX `water_entries_member_import_idx` ON `water_entries` (`member_id`,`import_job_id`);--> statement-breakpoint
CREATE INDEX `weight_entries_member_import_idx` ON `weight_entries` (`member_id`,`import_job_id`);