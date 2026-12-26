CREATE TABLE `messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sender` integer NOT NULL,
	`recipient` integer NOT NULL,
	`body` text NOT NULL,
	`sent` integer NOT NULL,
	`opened` integer,
	FOREIGN KEY (`sender`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`recipient`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `dialog` ON `messages` (`sender`,`recipient`,`id`);--> statement-breakpoint
CREATE INDEX `incoming` ON `messages` (`recipient`,`opened`);--> statement-breakpoint
CREATE TABLE `people` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`account` text NOT NULL,
	`name` text NOT NULL,
	`photo` text NOT NULL,
	`seen` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `people_account_unique` ON `people` (`account`);