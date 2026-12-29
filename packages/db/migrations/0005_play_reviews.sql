CREATE TABLE `play_reviews` (
	`app` text NOT NULL,
	`review_id` text NOT NULL,
	`stars` integer NOT NULL,
	`text` text NOT NULL,
	`version` text NOT NULL,
	`at` integer NOT NULL,
	PRIMARY KEY(`app`, `review_id`)
);
--> statement-breakpoint
CREATE INDEX `play_reviews_app_at` ON `play_reviews` (`app`,`at`);--> statement-breakpoint
CREATE INDEX `play_reviews_at` ON `play_reviews` (`at`);