CREATE TABLE "client_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"archived_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "client_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"archived_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "source_id" uuid;--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "category_id" uuid;--> statement-breakpoint
ALTER TABLE "client_categories" ADD CONSTRAINT "client_categories_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_sources" ADD CONSTRAINT "client_sources_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "client_categories_org_idx" ON "client_categories" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "client_categories_org_lower_name_idx" ON "client_categories" USING btree ("organization_id",lower("name"));--> statement-breakpoint
CREATE INDEX "client_sources_org_idx" ON "client_sources" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "client_sources_org_lower_name_idx" ON "client_sources" USING btree ("organization_id",lower("name"));--> statement-breakpoint
ALTER TABLE "clients" ADD CONSTRAINT "clients_source_id_client_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."client_sources"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clients" ADD CONSTRAINT "clients_category_id_client_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."client_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "clients_org_source_id_idx" ON "clients" USING btree ("organization_id","source_id");--> statement-breakpoint
CREATE INDEX "clients_org_category_id_idx" ON "clients" USING btree ("organization_id","category_id");--> statement-breakpoint
-- Backfill existing free-text sources into client_sources (one row per org + case-insensitive name; keep the most common spelling), then map source_id, then drop the text column.
INSERT INTO "client_sources" ("id", "organization_id", "name", "sort_order", "created_at", "archived_at")
SELECT gen_random_uuid(), "organization_id", "name", 0, now(), NULL
FROM (
  SELECT DISTINCT ON ("organization_id", "lower_name")
    "organization_id",
    "name"
  FROM (
    SELECT
      "organization_id",
      lower(trim("source")) AS "lower_name",
      trim("source") AS "name",
      count(*) AS "n"
    FROM "clients"
    WHERE "source" IS NOT NULL AND trim("source") <> ''
    GROUP BY "organization_id", lower(trim("source")), trim("source")
  ) "counts"
  ORDER BY "organization_id", "lower_name", "n" DESC, "name"
) "picked";
--> statement-breakpoint
UPDATE "clients" AS "c"
SET "source_id" = "s"."id"
FROM "client_sources" AS "s"
WHERE "c"."organization_id" = "s"."organization_id"
  AND "c"."source" IS NOT NULL
  AND trim("c"."source") <> ''
  AND lower(trim("c"."source")) = lower("s"."name");
--> statement-breakpoint
ALTER TABLE "clients" DROP COLUMN "source";
