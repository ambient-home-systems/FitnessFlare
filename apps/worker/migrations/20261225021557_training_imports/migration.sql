ALTER TABLE `exercises` ADD `import_job_id` text;--> statement-breakpoint
CREATE INDEX `activities_member_import_idx` ON `activities` (`member_id`,`import_job_id`);--> statement-breakpoint
CREATE INDEX `exercises_member_import_idx` ON `exercises` (`member_id`,`import_job_id`);