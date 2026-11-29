CREATE TYPE "public"."receivable_payment_method" AS ENUM('pix', 'transfer', 'cash', 'other');--> statement-breakpoint
CREATE TYPE "public"."receivable_status" AS ENUM('pending', 'paid', 'cancelled');--> statement-breakpoint
CREATE TABLE "receivables" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"contract_id" uuid NOT NULL,
	"quote_id" uuid,
	"label" text NOT NULL,
	"position" integer NOT NULL,
	"amount_cents" integer NOT NULL,
	"due_date" date NOT NULL,
	"status" "receivable_status" DEFAULT 'pending' NOT NULL,
	"paid_at" timestamp,
	"payment_method" "receivable_payment_method",
	"cancelled_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "receivables_amount_cents_positive" CHECK ("receivables"."amount_cents" > 0)
);
--> statement-breakpoint
ALTER TABLE "receivables" ADD CONSTRAINT "receivables_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receivables" ADD CONSTRAINT "receivables_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receivables" ADD CONSTRAINT "receivables_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receivables" ADD CONSTRAINT "receivables_quote_id_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "receivables_org_status_idx" ON "receivables" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "receivables_org_due_date_idx" ON "receivables" USING btree ("organization_id","due_date");--> statement-breakpoint
CREATE UNIQUE INDEX "receivables_contract_position_idx" ON "receivables" USING btree ("contract_id","position");