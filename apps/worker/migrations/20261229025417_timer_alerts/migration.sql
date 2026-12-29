CREATE TABLE `push_subscriptions` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`endpoint` text NOT NULL,
	`p256dh` text NOT NULL,
	`auth` text NOT NULL,
	`device` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_push_subscriptions_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `timer_alerts` (
	`id` text PRIMARY KEY,
	`member_id` text NOT NULL,
	`due_at` text NOT NULL,
	`kind` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_timer_alerts_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE UNIQUE INDEX `push_subscriptions_member_endpoint_unique` ON `push_subscriptions` (`member_id`,`endpoint`);--> statement-breakpoint
CREATE INDEX `timer_alerts_member_due_idx` ON `timer_alerts` (`member_id`,`due_at`);