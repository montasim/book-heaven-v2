CREATE TABLE "code" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "outbox" ADD COLUMN "key" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "place" ADD COLUMN "id" serial NOT NULL;--> statement-breakpoint
CREATE INDEX "code_email" ON "code" USING btree ("email");--> statement-breakpoint
ALTER TABLE "place" ADD CONSTRAINT "place_id_unique" UNIQUE("id");