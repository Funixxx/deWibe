CREATE TABLE `collection` (
	`account` text NOT NULL,
	`track` text NOT NULL,
	`info` text NOT NULL,
	`added` integer NOT NULL,
	PRIMARY KEY(`account`, `track`)
);
