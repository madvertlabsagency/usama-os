CREATE TABLE "media_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"kind" text DEFAULT 'logo' NOT NULL,
	"file_name" text,
	"mime_type" text NOT NULL,
	"byte_size" integer NOT NULL,
	"sha256" text NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "businesses" ALTER COLUMN "priority" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "businesses" ALTER COLUMN "priority" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "user_preferences" ALTER COLUMN "inactivity_thresholds" SET DEFAULT '{"p0":2,"p1":4,"p2":7,"p3":14,"someday":null,"parked":null,"unset":7}'::jsonb;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "secondary_color" text;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "logo_asset_id" uuid;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "wordmark_asset_id" uuid;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "offerings" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "media_assets_owner_id_kind_index" ON "media_assets" USING btree ("owner_id","kind");
--> statement-breakpoint
SELECT app.finalize_security();
