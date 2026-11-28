import "server-only";

import { and, asc, desc, eq, inArray, isNotNull, isNull, max, or } from "drizzle-orm";
import { notFound } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { clients, quoteItems, quotes, services } from "@/db/schema";
import { requireOrg } from "@/lib/auth/org";
import { createContractFromQuote } from "@/lib/contracts";
import {
  calculateQuoteItemLineTotal,
  calculateQuoteTotals,
} from "@/lib/quotes/totals";
import {
  parseQuoteFields,
  type QuoteFields,
} from "@/lib/quotes/validation";
import { listServices } from "@/lib/services";
import { getCommercialSettings, type CommercialSettingsRow } from "@/lib/services/settings";

export type QuoteRow = typeof quotes.$inferSelect;
export type QuoteItemRow = typeof quoteItems.$inferSelect;
export type QuoteWithItems = { quote: QuoteRow; items: QuoteItemRow[] };

export type QuoteFieldErrors = Record<string, string[]>;

export type QuoteMutationResult =
  | { ok: true; id: string }
  | { ok: false; error: string; fieldErrors?: QuoteFieldErrors };

export type ListQuotesOptions = {
  /** active (default) = archived_at IS NULL; archived = archived_at IS NOT NULL */
  status?: "active" | "archived";
};

const quoteIdSchema = z.uuid("ID de orçamento inválido");

const NUMBER_CONFLICT = "Não foi possível gerar o número do orçamento. Tente de novo.";
const DRAFT_ONLY = "Só é possível editar um orçamento em rascunho";
const ARCHIVE_STATUS = "Só é possível arquivar um orçamento em rascunho ou recusado";
const ARCHIVED_CLIENT = "Não é possível usar um cliente arquivado";
const INVALID_CLIENT = "Cliente inválido";
const INVALID_SERVICE = "Serviço inválido";
const MAX_NUMBER_ATTEMPTS = 3;

function fieldErrorsFromZod(error: z.ZodError): QuoteFieldErrors {
  const flat = error.flatten().fieldErrors as Record<string, string[] | undefined>;
  const out: QuoteFieldErrors = {};
  for (const [key, messages] of Object.entries(flat)) {
    if (Array.isArray(messages) && messages.length > 0) out[key] = messages;
  }
  return out;
}

function parseQuoteId(quoteId: string) {
  const parsed = quoteIdSchema.safeParse(quoteId);
  if (!parsed.success) notFound();
  return parsed.data;
}

const clientIdSchema = z.uuid("ID de cliente inválido");

function parseClientId(clientId: string) {
  const parsed = clientIdSchema.safeParse(clientId);
  if (!parsed.success) notFound();
  return parsed.data;
}

function isUniqueViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && "code" in err && (err as { code: string }).code === "23505";
}

function toQuoteSnapshotColumns(
  orgName: string,
  fields: QuoteFields,
  settings: CommercialSettingsRow | null,
) {
  const travelCents = fields.travelCents ?? 0;
  const cashDiscountPercent = settings?.cashDiscountPercent ?? null;
  const reservationPercent = settings?.reservationPercent ?? null;
  const totals = calculateQuoteTotals({
    items: fields.items.map((item) => ({
      unitPriceCents: item.unitPriceCents,
      extraHours: item.extraHours,
      extraHourPriceCents: item.extraHourPriceCents,
      quantity: item.quantity,
    })),
    travelCents,
    applyCashDiscount: fields.applyCashDiscount,
    cashDiscountPercent,
    reservationPercent,
  });

  return {
    clientId: fields.clientId,
    title: fields.title,
    eventDate: fields.eventDate,
    validUntil: fields.validUntil,
    notes: fields.notes,
    reservationPercent,
    cashDiscountPercent,
    applyCashDiscount: fields.applyCashDiscount,
    travelCents,
    commercialNotes: settings?.notes ?? null,
    storiesDeliveryDays: settings?.storiesDeliveryDays ?? null,
    galleryDeliveryDays: settings?.galleryDeliveryDays ?? null,
    alignmentDaysBefore: settings?.alignmentDaysBefore ?? null,
    orgNameSnapshot: orgName,
    subtotalCents: totals.subtotalCents,
    discountCents: totals.discountCents,
    totalCents: totals.totalCents,
    reservationCents: totals.reservationCents,
  };
}

function toItemColumns(orgId: string, quoteId: string, items: QuoteFields["items"]) {
  return items.map((item, index) => ({
    quoteId,
    organizationId: orgId,
    serviceId: item.serviceId,
    sortOrder: index,
    name: item.name,
    description: item.description,
    durationMinutes: item.durationHours != null ? item.durationHours * 60 : null,
    quantity: item.quantity,
    unitPriceCents: item.unitPriceCents,
    extraHours: item.extraHours,
    extraHourPriceCents: item.extraHourPriceCents,
    plusTravel: item.plusTravel,
    deliverables: item.deliverables,
    lineTotalCents: calculateQuoteItemLineTotal({
      unitPriceCents: item.unitPriceCents,
      extraHours: item.extraHours,
      extraHourPriceCents: item.extraHourPriceCents,
      quantity: item.quantity,
    }),
  }));
}

async function assertQuoteRelations(
  orgId: string,
  fields: QuoteFields,
): Promise<QuoteMutationResult | null> {
  const [client] = await db
    .select({ id: clients.id, archivedAt: clients.archivedAt })
    .from(clients)
    .where(and(eq(clients.id, fields.clientId), eq(clients.organizationId, orgId)))
    .limit(1);

  if (!client) {
    return { ok: false, error: INVALID_CLIENT, fieldErrors: { clientId: [INVALID_CLIENT] } };
  }
  if (client.archivedAt) {
    return { ok: false, error: ARCHIVED_CLIENT, fieldErrors: { clientId: [ARCHIVED_CLIENT] } };
  }

  const serviceIds = [
    ...new Set(fields.items.map((item) => item.serviceId).filter((id): id is string => id != null)),
  ];
  if (serviceIds.length > 0) {
    const rows = await db
      .select({ id: services.id })
      .from(services)
      .where(and(eq(services.organizationId, orgId), inArray(services.id, serviceIds)));
    if (rows.length !== serviceIds.length) {
      return { ok: false, error: INVALID_SERVICE, fieldErrors: { items: [INVALID_SERVICE] } };
    }
  }

  return null;
}

async function nextQuoteNumber(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  orgId: string,
) {
  const [row] = await tx
    .select({ maxNumber: max(quotes.number) })
    .from(quotes)
    .where(eq(quotes.organizationId, orgId));
  return (row?.maxNumber ?? 0) + 1;
}

export async function listQuotes(
  slug: string,
  options: ListQuotesOptions = {},
): Promise<QuoteRow[]> {
  const { org } = await requireOrg(slug);
  const status = options.status === "archived" ? "archived" : "active";
  const archivedClause =
    status === "archived" ? isNotNull(quotes.archivedAt) : isNull(quotes.archivedAt);

  return db
    .select()
    .from(quotes)
    .where(and(eq(quotes.organizationId, org.id), archivedClause))
    .orderBy(desc(quotes.createdAt), desc(quotes.number));
}

/** Orçamentos de um cliente nesta org (ativos e arquivados). Id inválido => notFound. */
export async function listQuotesForClient(slug: string, clientId: string): Promise<QuoteRow[]> {
  const { org } = await requireOrg(slug);
  const id = parseClientId(clientId);

  return db
    .select()
    .from(quotes)
    .where(and(eq(quotes.organizationId, org.id), eq(quotes.clientId, id)))
    .orderBy(desc(quotes.createdAt), desc(quotes.number));
}

export async function getQuote(slug: string, quoteId: string): Promise<QuoteWithItems> {
  const { org } = await requireOrg(slug);
  const id = parseQuoteId(quoteId);

  const [quote] = await db
    .select()
    .from(quotes)
    .where(and(eq(quotes.id, id), eq(quotes.organizationId, org.id)))
    .limit(1);

  if (!quote) notFound();

  const items = await db
    .select()
    .from(quoteItems)
    .where(and(eq(quoteItems.quoteId, id), eq(quoteItems.organizationId, org.id)))
    .orderBy(quoteItems.sortOrder);

  return { quote, items };
}

export async function createQuote(slug: string, data: unknown): Promise<QuoteMutationResult> {
  const { org, user } = await requireOrg(slug);
  const parsed = parseQuoteFields(data);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Dados inválidos",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const fields = parsed.data;
  const relationError = await assertQuoteRelations(org.id, fields);
  if (relationError) return relationError;

  const settings = await getCommercialSettings(slug);
  const snapshot = toQuoteSnapshotColumns(org.name, fields, settings);
  const now = new Date();

  for (let attempt = 1; attempt <= MAX_NUMBER_ATTEMPTS; attempt++) {
    try {
      const row = await db.transaction(async (tx) => {
        const number = await nextQuoteNumber(tx, org.id);
        const [created] = await tx
          .insert(quotes)
          .values({
            ...snapshot,
            organizationId: org.id,
            createdBy: user.id,
            status: "draft",
            number,
            createdAt: now,
            updatedAt: now,
            archivedAt: null,
          })
          .returning({ id: quotes.id });

        if (!created) throw new Error("QUOTE_INSERT_FAILED");

        await tx.insert(quoteItems).values(toItemColumns(org.id, created.id, fields.items));
        return created;
      });

      return { ok: true, id: row.id };
    } catch (err) {
      if (isUniqueViolation(err) && attempt < MAX_NUMBER_ATTEMPTS) continue;
      if (isUniqueViolation(err)) {
        return { ok: false, error: NUMBER_CONFLICT };
      }
      throw err;
    }
  }

  return { ok: false, error: NUMBER_CONFLICT };
}

export async function updateQuote(
  slug: string,
  quoteId: string,
  data: unknown,
): Promise<QuoteMutationResult> {
  const { org } = await requireOrg(slug);
  const id = parseQuoteId(quoteId);
  const parsed = parseQuoteFields(data);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Dados inválidos",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const [existing] = await db
    .select({ id: quotes.id, status: quotes.status })
    .from(quotes)
    .where(and(eq(quotes.id, id), eq(quotes.organizationId, org.id)))
    .limit(1);

  if (!existing) notFound();
  if (existing.status !== "draft") {
    return { ok: false, error: DRAFT_ONLY };
  }

  const fields = parsed.data;
  const relationError = await assertQuoteRelations(org.id, fields);
  if (relationError) return relationError;

  const settings = await getCommercialSettings(slug);
  const snapshot = toQuoteSnapshotColumns(org.name, fields, settings);
  const now = new Date();

  await db.transaction(async (tx) => {
    const updated = await tx
      .update(quotes)
      .set({
        ...snapshot,
        updatedAt: now,
        // organizationId, number, status e createdBy ficam de fora
      })
      .where(and(eq(quotes.id, id), eq(quotes.organizationId, org.id), eq(quotes.status, "draft")))
      .returning({ id: quotes.id });

    if (updated.length === 0) notFound();

    await tx
      .delete(quoteItems)
      .where(and(eq(quoteItems.quoteId, id), eq(quoteItems.organizationId, org.id)));

    await tx.insert(quoteItems).values(toItemColumns(org.id, id, fields.items));
  });

  return { ok: true, id };
}

export async function archiveQuote(slug: string, quoteId: string): Promise<QuoteMutationResult> {
  const { org } = await requireOrg(slug);
  const id = parseQuoteId(quoteId);

  const [existing] = await db
    .select({ id: quotes.id, status: quotes.status })
    .from(quotes)
    .where(and(eq(quotes.id, id), eq(quotes.organizationId, org.id)))
    .limit(1);

  if (!existing) notFound();
  if (existing.status !== "draft" && existing.status !== "rejected") {
    return { ok: false, error: ARCHIVE_STATUS };
  }

  const now = new Date();
  const updated = await db
    .update(quotes)
    .set({ archivedAt: now, updatedAt: now })
    .where(and(eq(quotes.id, id), eq(quotes.organizationId, org.id)))
    .returning({ id: quotes.id });

  if (updated.length === 0) notFound();
  return { ok: true, id: updated[0]!.id };
}

export async function restoreQuote(slug: string, quoteId: string): Promise<{ id: string }> {
  const { org } = await requireOrg(slug);
  const id = parseQuoteId(quoteId);
  const now = new Date();

  const updated = await db
    .update(quotes)
    .set({ archivedAt: null, updatedAt: now })
    .where(and(eq(quotes.id, id), eq(quotes.organizationId, org.id)))
    .returning({ id: quotes.id });

  if (updated.length === 0) notFound();
  return { id: updated[0]!.id };
}

const ARCHIVED_STATUS = "Não é possível alterar o status de um orçamento arquivado";
const SEND_ONLY_DRAFT = "Só é possível enviar um orçamento em rascunho";
const ACCEPT_ONLY_SENT = "Só é possível aceitar um orçamento enviado";
const REJECT_ONLY_SENT = "Só é possível recusar um orçamento enviado";
const EXPIRE_ONLY_SENT = "Só é possível marcar como expirado um orçamento enviado";

async function loadQuoteForStatus(slug: string, quoteId: string) {
  const { org } = await requireOrg(slug);
  const id = parseQuoteId(quoteId);
  const [existing] = await db
    .select({ id: quotes.id, status: quotes.status, archivedAt: quotes.archivedAt })
    .from(quotes)
    .where(and(eq(quotes.id, id), eq(quotes.organizationId, org.id)))
    .limit(1);

  if (!existing) notFound();
  return { org, id, existing };
}

export async function sendQuote(slug: string, quoteId: string): Promise<QuoteMutationResult> {
  const { org, id, existing } = await loadQuoteForStatus(slug, quoteId);
  if (existing.archivedAt) return { ok: false, error: ARCHIVED_STATUS };
  if (existing.status !== "draft") return { ok: false, error: SEND_ONLY_DRAFT };

  const now = new Date();
  const updated = await db
    .update(quotes)
    .set({ status: "sent", sentAt: now, updatedAt: now })
    .where(
      and(
        eq(quotes.id, id),
        eq(quotes.organizationId, org.id),
        eq(quotes.status, "draft"),
        isNull(quotes.archivedAt),
      ),
    )
    .returning({ id: quotes.id });

  if (updated.length === 0) notFound();
  return { ok: true, id: updated[0]!.id };
}

class AcceptContractError extends Error {
  readonly result: Extract<QuoteMutationResult, { ok: false }>;
  constructor(result: Extract<QuoteMutationResult, { ok: false }>) {
    super(result.error);
    this.name = "AcceptContractError";
    this.result = result;
  }
}

export async function acceptQuote(slug: string, quoteId: string): Promise<QuoteMutationResult> {
  const { org, id, existing } = await loadQuoteForStatus(slug, quoteId);
  if (existing.archivedAt) return { ok: false, error: ARCHIVED_STATUS };
  if (existing.status !== "sent") return { ok: false, error: ACCEPT_ONLY_SENT };

  const now = new Date();
  try {
    const updated = await db.transaction(async (tx) => {
      const rows = await tx
        .update(quotes)
        .set({ status: "accepted", acceptedAt: now, updatedAt: now })
        .where(
          and(
            eq(quotes.id, id),
            eq(quotes.organizationId, org.id),
            eq(quotes.status, "sent"),
            isNull(quotes.archivedAt),
          ),
        )
        .returning({ id: quotes.id });

      if (rows.length === 0) notFound();

      // Se o contrato falhar, a transação desfaz o aceite. Sem registros financeiros.
      const contractResult = await createContractFromQuote(slug, id, tx);
      if (!contractResult.ok) {
        throw new AcceptContractError({
          ok: false,
          error: contractResult.error,
          fieldErrors: contractResult.fieldErrors,
        });
      }
      return rows[0]!;
    });
    return { ok: true, id: updated.id };
  } catch (err) {
    if (err instanceof AcceptContractError) return err.result;
    throw err;
  }
}

export async function rejectQuote(slug: string, quoteId: string): Promise<QuoteMutationResult> {
  const { org, id, existing } = await loadQuoteForStatus(slug, quoteId);
  if (existing.archivedAt) return { ok: false, error: ARCHIVED_STATUS };
  if (existing.status !== "sent") return { ok: false, error: REJECT_ONLY_SENT };

  const now = new Date();
  const updated = await db
    .update(quotes)
    .set({ status: "rejected", rejectedAt: now, updatedAt: now })
    .where(
      and(
        eq(quotes.id, id),
        eq(quotes.organizationId, org.id),
        eq(quotes.status, "sent"),
        isNull(quotes.archivedAt),
      ),
    )
    .returning({ id: quotes.id });

  if (updated.length === 0) notFound();
  return { ok: true, id: updated[0]!.id };
}

/** Manual status change only. Does not create a contract or receivables. */
export async function expireQuote(slug: string, quoteId: string): Promise<QuoteMutationResult> {
  const { org, id, existing } = await loadQuoteForStatus(slug, quoteId);
  if (existing.archivedAt) return { ok: false, error: ARCHIVED_STATUS };
  if (existing.status !== "sent") return { ok: false, error: EXPIRE_ONLY_SENT };

  const now = new Date();
  const updated = await db
    .update(quotes)
    .set({ status: "expired", expiredAt: now, updatedAt: now })
    .where(
      and(
        eq(quotes.id, id),
        eq(quotes.organizationId, org.id),
        eq(quotes.status, "sent"),
        isNull(quotes.archivedAt),
      ),
    )
    .returning({ id: quotes.id });

  if (updated.length === 0) notFound();
  return { ok: true, id: updated[0]!.id };
}

export type QuoteFormClientOption = { id: string; name: string; archived: boolean };

export type QuoteFormServiceOption = {
  id: string;
  name: string;
  description: string | null;
  durationHours: number;
  priceCents: number;
  extraHourPriceCents: number | null;
  plusTravel: boolean;
  deliverables: string[];
};

export type QuoteFormOptions = {
  clients: QuoteFormClientOption[];
  services: QuoteFormServiceOption[];
  /** Condições comerciais atuais da org. null = não cadastrado (sem percentual inventado). */
  settings: { cashDiscountPercent: number | null; reservationPercent: number | null };
};

/** Mapa id -> nome dos clientes da org (inclui arquivados), só para exibir na lista. */
export async function listQuoteClientNames(slug: string): Promise<Record<string, string>> {
  const { org } = await requireOrg(slug);
  const rows = await db
    .select({ id: clients.id, name: clients.name })
    .from(clients)
    .where(eq(clients.organizationId, org.id));
  return Object.fromEntries(rows.map((row) => [row.id, row.name]));
}

/**
 * Opções do formulário: clientes ativos (mais o cliente atual do orçamento, se arquivado),
 * serviços ativos do catálogo e as condições comerciais atuais. Tudo filtrado pela org da sessão.
 */
export async function getQuoteFormOptions(
  slug: string,
  currentClientId?: string,
): Promise<QuoteFormOptions> {
  const { org } = await requireOrg(slug);

  const clientRows = await db
    .select({ id: clients.id, name: clients.name, archivedAt: clients.archivedAt })
    .from(clients)
    .where(
      and(
        eq(clients.organizationId, org.id),
        currentClientId
          ? or(isNull(clients.archivedAt), eq(clients.id, currentClientId))
          : isNull(clients.archivedAt),
      ),
    )
    .orderBy(asc(clients.name));

  const serviceRows = await listServices(slug);
  const settings = await getCommercialSettings(slug);

  return {
    clients: clientRows.map((row) => ({
      id: row.id,
      name: row.name,
      archived: row.archivedAt !== null,
    })),
    services: serviceRows.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      durationHours: Math.round(row.durationMinutes / 60),
      priceCents: row.priceCents,
      extraHourPriceCents: row.extraHourPriceCents,
      plusTravel: row.plusTravel,
      deliverables: row.deliverables,
    })),
    settings: {
      cashDiscountPercent: settings?.cashDiscountPercent ?? null,
      reservationPercent: settings?.reservationPercent ?? null,
    },
  };
}
