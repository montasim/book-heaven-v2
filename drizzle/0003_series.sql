CREATE TABLE "author" (
	"id" serial PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"bio" text DEFAULT '' NOT NULL,
	"source" text DEFAULT '' NOT NULL,
	CONSTRAINT "author_key_unique" UNIQUE("key")
);
--> statement-breakpoint
ALTER TABLE "book" ADD COLUMN "series" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "book" ADD COLUMN "part" real;