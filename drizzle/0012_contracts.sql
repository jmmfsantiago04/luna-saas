CREATE TYPE "public"."contract_status" AS ENUM('draft', 'sent', 'signed', 'cancelled');--> statement-breakpoint
CREATE TABLE "contract_clauses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contract_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contract_template_clauses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"template_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contract_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"archived_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "contracts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"quote_id" uuid NOT NULL,
	"created_by" uuid,
	"signed_by" uuid,
	"status" "contract_status" DEFAULT 'draft' NOT NULL,
	"number" integer NOT NULL,
	"title" text,
	"notes" text,
	"event_date" date,
	"valid_until" date,
	"reservation_percent" integer,
	"cash_discount_percent" integer,
	"apply_cash_discount" boolean DEFAULT false NOT NULL,
	"travel_cents" integer DEFAULT 0 NOT NULL,
	"commercial_notes" text,
	"stories_delivery_days" integer,
	"gallery_delivery_days" integer,
	"alignment_days_before" integer,
	"org_name_snapshot" text NOT NULL,
	"client_name_snapshot" text NOT NULL,
	"subtotal_cents" integer NOT NULL,
	"discount_cents" integer NOT NULL,
	"total_cents" integer NOT NULL,
	"reservation_cents" integer,
	"sent_at" timestamp,
	"signed_at" timestamp,
	"cancelled_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"archived_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "contract_clauses" ADD CONSTRAINT "contract_clauses_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_clauses" ADD CONSTRAINT "contract_clauses_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_template_clauses" ADD CONSTRAINT "contract_template_clauses_template_id_contract_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."contract_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_template_clauses" ADD CONSTRAINT "contract_template_clauses_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_templates" ADD CONSTRAINT "contract_templates_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_quote_id_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_signed_by_users_id_fk" FOREIGN KEY ("signed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contract_clauses_contract_idx" ON "contract_clauses" USING btree ("contract_id");--> statement-breakpoint
CREATE INDEX "contract_clauses_org_idx" ON "contract_clauses" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "contract_template_clauses_template_idx" ON "contract_template_clauses" USING btree ("template_id");--> statement-breakpoint
CREATE INDEX "contract_template_clauses_org_idx" ON "contract_template_clauses" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "contract_templates_org_idx" ON "contract_templates" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "contract_templates_org_archived_idx" ON "contract_templates" USING btree ("organization_id","archived_at");--> statement-breakpoint
CREATE UNIQUE INDEX "contract_templates_org_lower_name_idx" ON "contract_templates" USING btree ("organization_id",lower("name"));--> statement-breakpoint
CREATE INDEX "contracts_org_idx" ON "contracts" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "contracts_org_status_idx" ON "contracts" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "contracts_org_client_idx" ON "contracts" USING btree ("organization_id","client_id");--> statement-breakpoint
CREATE INDEX "contracts_org_archived_idx" ON "contracts" USING btree ("organization_id","archived_at");--> statement-breakpoint
CREATE UNIQUE INDEX "contracts_org_number_idx" ON "contracts" USING btree ("organization_id","number");--> statement-breakpoint
CREATE UNIQUE INDEX "contracts_open_quote_idx" ON "contracts" USING btree ("quote_id") WHERE "contracts"."status" <> 'cancelled';