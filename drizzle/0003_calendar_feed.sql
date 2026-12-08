ALTER TABLE "users" ADD COLUMN "calendar_feed_token" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "calendar_include_confidential" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_calendarFeedToken_unique" UNIQUE("calendar_feed_token");