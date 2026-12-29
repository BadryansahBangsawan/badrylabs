ALTER TABLE `alerts` ADD `push_sent_at` integer;--> statement-breakpoint
ALTER TABLE `alerts` ADD `push_closed_sent_at` integer;--> statement-breakpoint
ALTER TABLE `alerts` ADD `alerted_at` integer;--> statement-breakpoint
-- Alerts that already went out must not count as new for a channel that is set up later.
UPDATE `alerts` SET `push_sent_at` = `sent_at`, `push_closed_sent_at` = `closed_sent_at`, `alerted_at` = `sent_at`;
