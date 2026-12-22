CREATE TABLE `movements` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`product_id` integer NOT NULL,
	`type` text NOT NULL,
	`quantity` integer NOT NULL,
	`note` text,
	`recorder_id` integer NOT NULL,
	`recorded_at` integer NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`recorder_id`) REFERENCES `employees`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "movements_quantity_positive" CHECK("movements"."quantity" > 0),
	CONSTRAINT "movements_type_allowed" CHECK("movements"."type" IN ('receipt', 'write-off'))
);
--> statement-breakpoint
CREATE INDEX `movements_product_idx` ON `movements` (`product_id`);