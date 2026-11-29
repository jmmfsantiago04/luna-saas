import { pgTable, pgEnum, text, timestamp, uuid, integer, boolean, primaryKey, uniqueIndex, index, date, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { INTERACTION_TYPES } from "../lib/clients/interaction-validation";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name"),
  email: text("email").notNull().unique(),
  emailVerified: timestamp("email_verified", { mode: "date" }),
  image: text("image"),
  passwordHash: text("password_hash"), // null for Google-only users
  // Incrementado no reset de senha para invalidar JWTs antigos (Credentials + Google).
  sessionVersion: integer("session_version").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const accounts = pgTable("accounts", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  provider: text("provider").notNull(),
  providerAccountId: text("provider_account_id").notNull(),
  refresh_token: text("refresh_token"),
  access_token: text("access_token"),
  expires_at: integer("expires_at"),
  token_type: text("token_type"),
  scope: text("scope"),
  id_token: text("id_token"),
  session_state: text("session_state"),
}, (t) => [primaryKey({ columns: [t.provider, t.providerAccountId] })]);

export const verificationTokens = pgTable("verification_tokens", {
  identifier: text("identifier").notNull(),
  token: text("token").notNull(),
  expires: timestamp("expires", { mode: "date" }).notNull(),
}, (t) => [primaryKey({ columns: [t.identifier, t.token] })]);

export const orgRole = pgEnum("org_role", ["owner", "admin"]);

export const organizations = pgTable("organizations", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const organizationMembers = pgTable("organization_members", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: orgRole("role").notNull().default("admin"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [uniqueIndex("org_member_unique").on(t.organizationId, t.userId)]);

export const organizationInvites = pgTable("organization_invites", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  role: orgRole("role").notNull().default("admin"),
  token: text("token").notNull().unique(),
  invitedBy: uuid("invited_by").references(() => users.id, { onDelete: "set null" }),
  expiresAt: timestamp("expires_at").notNull(),
  acceptedAt: timestamp("accepted_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const loginAttempts = pgTable("login_attempts", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  ip: text("ip"),
  success: boolean("success").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [index("login_attempts_email_created_at_idx").on(t.email, t.createdAt)]);

export const passwordResetTokens = pgTable("password_reset_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  usedAt: timestamp("used_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [index("password_reset_tokens_user_created_idx").on(t.userId, t.createdAt)]);
export const clientSources = pgTable("client_sources", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  archivedAt: timestamp("archived_at"),
}, (t) => [
  index("client_sources_org_idx").on(t.organizationId),
  uniqueIndex("client_sources_org_lower_name_idx").on(t.organizationId, sql`lower(${t.name})`),
]);

export const clientCategories = pgTable("client_categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  archivedAt: timestamp("archived_at"),
}, (t) => [
  index("client_categories_org_idx").on(t.organizationId),
  uniqueIndex("client_categories_org_lower_name_idx").on(t.organizationId, sql`lower(${t.name})`),
]);

export const clientType = pgEnum("client_type", ["person", "company"]);

/** CRM clients: tenant-scoped contacts, not login users. Email is optional and not unique. */
export const clients = pgTable("clients", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  type: clientType("type").notNull().default("person"),
  email: text("email"),
  phone: text("phone"),
  contact: text("contact"),
  sourceId: uuid("source_id").references(() => clientSources.id, { onDelete: "restrict" }),
  categoryId: uuid("category_id").references(() => clientCategories.id, { onDelete: "restrict" }),
  notes: text("notes"),
  // Ficha completa (opcionais)
  document: text("document"), // CPF ou CNPJ
  birthDate: date("birth_date", { mode: "string" }), // YYYY-MM-DD
  addressStreet: text("address_street"),
  addressCity: text("address_city"),
  addressState: text("address_state"),
  addressZip: text("address_zip"),
  instagram: text("instagram"),
  website: text("website"),
  tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  archivedAt: timestamp("archived_at"),
}, (t) => [
  index("clients_org_id_idx").on(t.organizationId),
  index("clients_org_name_idx").on(t.organizationId, t.name),
  index("clients_org_email_idx").on(t.organizationId, t.email),
  index("clients_org_archived_at_idx").on(t.organizationId, t.archivedAt),
  index("clients_org_source_id_idx").on(t.organizationId, t.sourceId),
  index("clients_org_category_id_idx").on(t.organizationId, t.categoryId),
]);

export const interactionType = pgEnum("interaction_type", INTERACTION_TYPES);

/** Timeline entries for a CRM client: notes, calls, meetings, WhatsApp. Tenant-scoped. */
export const clientInteractions = pgTable("client_interactions", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  type: interactionType("type").notNull(),
  content: text("content").notNull(),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("client_interactions_timeline_idx").on(t.organizationId, t.clientId, t.occurredAt),
]);

/** Catalog services: tenant-scoped packages (duration, price in cents, deliverables). */
export const services = pgTable("services", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  durationMinutes: integer("duration_minutes").notNull(),
  priceCents: integer("price_cents").notNull(),
  extraHourPriceCents: integer("extra_hour_price_cents"),
  plusTravel: boolean("plus_travel").notNull().default(false),
  deliverables: text("deliverables").array().notNull().default(sql`'{}'::text[]`),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  archivedAt: timestamp("archived_at"),
}, (t) => [
  index("services_org_idx").on(t.organizationId),
  index("services_org_archived_idx").on(t.organizationId, t.archivedAt),
  uniqueIndex("services_org_lower_name_idx").on(t.organizationId, sql`lower(${t.name})`),
]);

/** Per-org commercial conditions (reservation, discounts, delivery windows). No hidden defaults. */
export const organizationCommercialSettings = pgTable("organization_commercial_settings", {
  organizationId: uuid("organization_id").primaryKey().references(() => organizations.id, { onDelete: "cascade" }),
  reservationPercent: integer("reservation_percent"),
  cashDiscountPercent: integer("cash_discount_percent"),
  storiesDeliveryDays: integer("stories_delivery_days"),
  galleryDeliveryDays: integer("gallery_delivery_days"),
  alignmentDaysBefore: integer("alignment_days_before"),
  notes: text("notes"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const quoteStatus = pgEnum("quote_status", ["draft", "sent", "accepted", "rejected", "expired"]);

/** Commercial quotes (orçamentos): tenant-scoped, with snapshotted prices and conditions. */
export const quotes = pgTable("quotes", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "restrict" }),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  status: quoteStatus("status").notNull().default("draft"),
  number: integer("number").notNull(),
  title: text("title"),
  eventDate: date("event_date", { mode: "string" }),
  validUntil: date("valid_until", { mode: "string" }),
  notes: text("notes"),
  reservationPercent: integer("reservation_percent"),
  cashDiscountPercent: integer("cash_discount_percent"),
  applyCashDiscount: boolean("apply_cash_discount").notNull().default(false),
  travelCents: integer("travel_cents").notNull().default(0),
  commercialNotes: text("commercial_notes"),
  storiesDeliveryDays: integer("stories_delivery_days"),
  galleryDeliveryDays: integer("gallery_delivery_days"),
  alignmentDaysBefore: integer("alignment_days_before"),
  orgNameSnapshot: text("org_name_snapshot").notNull(),
  subtotalCents: integer("subtotal_cents").notNull(),
  discountCents: integer("discount_cents").notNull(),
  totalCents: integer("total_cents").notNull(),
  reservationCents: integer("reservation_cents"),
  sentAt: timestamp("sent_at"),
  acceptedAt: timestamp("accepted_at"),
  rejectedAt: timestamp("rejected_at"),
  expiredAt: timestamp("expired_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  archivedAt: timestamp("archived_at"),
}, (t) => [
  index("quotes_org_idx").on(t.organizationId),
  index("quotes_org_status_idx").on(t.organizationId, t.status),
  index("quotes_org_client_idx").on(t.organizationId, t.clientId),
  index("quotes_org_archived_idx").on(t.organizationId, t.archivedAt),
  uniqueIndex("quotes_org_number_idx").on(t.organizationId, t.number),
]);

/** Line items of a quote, with snapshotted catalog fields (not live prices). */
export const quoteItems = pgTable("quote_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  quoteId: uuid("quote_id").notNull().references(() => quotes.id, { onDelete: "cascade" }),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  serviceId: uuid("service_id").references(() => services.id, { onDelete: "set null" }),
  sortOrder: integer("sort_order").notNull().default(0),
  name: text("name").notNull(),
  description: text("description"),
  durationMinutes: integer("duration_minutes"),
  quantity: integer("quantity").notNull().default(1),
  unitPriceCents: integer("unit_price_cents").notNull(),
  extraHours: integer("extra_hours").notNull().default(0),
  extraHourPriceCents: integer("extra_hour_price_cents"),
  plusTravel: boolean("plus_travel").notNull().default(false),
  deliverables: text("deliverables").array().notNull().default(sql`'{}'::text[]`),
  lineTotalCents: integer("line_total_cents").notNull(),
}, (t) => [
  index("quote_items_quote_idx").on(t.quoteId),
  index("quote_items_org_idx").on(t.organizationId),
]);

export const contractStatus = pgEnum("contract_status", ["draft", "sent", "signed", "cancelled"]);

/** Reusable contract templates, tenant-scoped. One may be marked default for generation. */
export const contractTemplates = pgTable("contract_templates", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  isDefault: boolean("is_default").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  archivedAt: timestamp("archived_at"),
}, (t) => [
  index("contract_templates_org_idx").on(t.organizationId),
  index("contract_templates_org_archived_idx").on(t.organizationId, t.archivedAt),
  uniqueIndex("contract_templates_org_lower_name_idx").on(t.organizationId, sql`lower(${t.name})`),
]);

/** Clauses of a reusable template (title + body with placeholders). */
export const contractTemplateClauses = pgTable("contract_template_clauses", {
  id: uuid("id").primaryKey().defaultRandom(),
  templateId: uuid("template_id").notNull().references(() => contractTemplates.id, { onDelete: "cascade" }),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  sortOrder: integer("sort_order").notNull().default(0),
  title: text("title").notNull(),
  body: text("body").notNull(),
}, (t) => [
  index("contract_template_clauses_template_idx").on(t.templateId),
  index("contract_template_clauses_org_idx").on(t.organizationId),
]);

/** Contracts generated from an accepted quote, with snapshotted commercial data. */
export const contracts = pgTable("contracts", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "restrict" }),
  quoteId: uuid("quote_id").notNull().references(() => quotes.id, { onDelete: "restrict" }),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  signedBy: uuid("signed_by").references(() => users.id, { onDelete: "set null" }),
  status: contractStatus("status").notNull().default("draft"),
  number: integer("number").notNull(),
  title: text("title"),
  notes: text("notes"),
  eventDate: date("event_date", { mode: "string" }),
  validUntil: date("valid_until", { mode: "string" }),
  reservationPercent: integer("reservation_percent"),
  cashDiscountPercent: integer("cash_discount_percent"),
  applyCashDiscount: boolean("apply_cash_discount").notNull().default(false),
  travelCents: integer("travel_cents").notNull().default(0),
  commercialNotes: text("commercial_notes"),
  storiesDeliveryDays: integer("stories_delivery_days"),
  galleryDeliveryDays: integer("gallery_delivery_days"),
  alignmentDaysBefore: integer("alignment_days_before"),
  orgNameSnapshot: text("org_name_snapshot").notNull(),
  clientNameSnapshot: text("client_name_snapshot").notNull(),
  subtotalCents: integer("subtotal_cents").notNull(),
  discountCents: integer("discount_cents").notNull(),
  totalCents: integer("total_cents").notNull(),
  reservationCents: integer("reservation_cents"),
  sentAt: timestamp("sent_at"),
  signedAt: timestamp("signed_at"),
  cancelledAt: timestamp("cancelled_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  archivedAt: timestamp("archived_at"),
}, (t) => [
  index("contracts_org_idx").on(t.organizationId),
  index("contracts_org_status_idx").on(t.organizationId, t.status),
  index("contracts_org_client_idx").on(t.organizationId, t.clientId),
  index("contracts_org_archived_idx").on(t.organizationId, t.archivedAt),
  uniqueIndex("contracts_org_number_idx").on(t.organizationId, t.number),
  uniqueIndex("contracts_open_quote_idx").on(t.quoteId).where(sql`${t.status} <> 'cancelled'`),
]);

/** Clauses of a specific contract (filled placeholders; editable while draft). */
export const contractClauses = pgTable("contract_clauses", {
  id: uuid("id").primaryKey().defaultRandom(),
  contractId: uuid("contract_id").notNull().references(() => contracts.id, { onDelete: "cascade" }),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  sortOrder: integer("sort_order").notNull().default(0),
  title: text("title").notNull(),
  body: text("body").notNull(),
}, (t) => [
  index("contract_clauses_contract_idx").on(t.contractId),
  index("contract_clauses_org_idx").on(t.organizationId),
]);

export const receivableStatus = pgEnum("receivable_status", ["pending", "paid", "cancelled"]);
export const receivablePaymentMethod = pgEnum("receivable_payment_method", ["pix", "transfer", "cash", "other"]);

/** Tenant-scoped installments generated from a contract. Amounts are snapshotted; overdue is computed, not stored. */
export const receivables = pgTable("receivables", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "restrict" }),
  contractId: uuid("contract_id").notNull().references(() => contracts.id, { onDelete: "restrict" }),
  quoteId: uuid("quote_id").references(() => quotes.id, { onDelete: "restrict" }),
  label: text("label").notNull(),
  position: integer("position").notNull(),
  amountCents: integer("amount_cents").notNull(),
  dueDate: date("due_date", { mode: "string" }).notNull(),
  status: receivableStatus("status").notNull().default("pending"),
  paidAt: timestamp("paid_at"),
  paymentMethod: receivablePaymentMethod("payment_method"),
  cancelledAt: timestamp("cancelled_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [
  check("receivables_amount_cents_positive", sql`${t.amountCents} > 0`),
  index("receivables_org_status_idx").on(t.organizationId, t.status),
  index("receivables_org_due_date_idx").on(t.organizationId, t.dueDate),
  uniqueIndex("receivables_contract_position_idx").on(t.contractId, t.position),
]);
