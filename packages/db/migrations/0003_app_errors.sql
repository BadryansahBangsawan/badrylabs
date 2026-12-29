CREATE TABLE `app_errors` (
	`key` text PRIMARY KEY NOT NULL,
	`app` text NOT NULL,
	`side` text NOT NULL,
	`message` text NOT NULL,
	`script` text NOT NULL,
	`line` integer NOT NULL,
	`path` text NOT NULL,
	`version` text NOT NULL,
	`count` integer NOT NULL,
	`first_at` integer NOT NULL,
	`last_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `app_errors_first_at` ON `app_errors` (`first_at`);--> statement-breakpoint
CREATE INDEX `app_errors_last_at` ON `app_errors` (`last_at`);