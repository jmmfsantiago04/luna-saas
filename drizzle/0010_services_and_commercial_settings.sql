CREATE TABLE "organization_commercial_settings" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"reservation_percent" integer,
	"cash_discount_percent" integer,
	"stories_delivery_days" integer,
	"gallery_delivery_days" integer,
	"alignment_days_before" integer,
	"notes" text,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "services" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"duration_minutes" integer NOT NULL,
	"price_cents" integer NOT NULL,
	"extra_hour_price_cents" integer,
	"plus_travel" boolean DEFAULT false NOT NULL,
	"deliverables" text[] DEFAULT '{}'::text[] NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"archived_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "organization_commercial_settings" ADD CONSTRAINT "organization_commercial_settings_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "services_org_idx" ON "services" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "services_org_archived_idx" ON "services" USING btree ("organization_id","archived_at");--> statement-breakpoint
CREATE UNIQUE INDEX "services_org_lower_name_idx" ON "services" USING btree ("organization_id",lower("name"));