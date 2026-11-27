import "server-only";

import { and, arrayContains, asc, count, desc, eq, getTableColumns, ilike, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm";
import { notFound } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { clientCategories, clients, clientSources } from "@/db/schema";
import { requireOrg } from "@/lib/auth/org";
import { parseClientFields, type ClientFields } from "@/lib/clients/validation";

export const CLIENTS_PAGE_SIZE = 20;

const clientIdSchema = z.uuid("ID de cliente inválido");

const optionalFilterUuid = (message: string) =>
  z.preprocess((value) => {
    if (value === undefined || value === null) return undefined;
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length === 0 ? undefined : trimmed;
  }, z.union([z.undefined(), z.uuid(message)])).optional();

const listFiltersSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    q: z
      .string()
      .trim()
      .max(200)
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    tag: z
      .string()
      .trim()
      .max(40)
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    sourceId: optionalFilterUuid("ID de origem inválido"),
    categoryId: optionalFilterUuid("ID de categoria inválido"),
    /** active (default) = archived_at IS NULL; archived = archived_at IS NOT NULL */
    status: z.enum(["active", "archived"]).default("active"),
  })
  .strict();

export type ListClientsFiltersInput = z.input<typeof listFiltersSchema>;
export type ListClientsFilters = z.output<typeof listFiltersSchema>;

export type ClientRow = typeof clients.$inferSelect & {
  sourceName: string | null;
  categoryName: string | null;
};

const clientWithNames = {
  ...getTableColumns(clients),
  sourceName: clientSources.name,
  categoryName: clientCategories.name,
};

export type ClientFieldErrors = Record<string, string[]>;

export type ClientMutationResult =
  | { ok: true; id: string }
  | { ok: false; error: string; fieldErrors?: ClientFieldErrors };

function fieldErrorsFromZod(error: z.ZodError): ClientFieldErrors {
  const flat = error.flatten().fieldErrors as Record<string, string[] | undefined>;
  const out: ClientFieldErrors = {};
  for (const [key, messages] of Object.entries(flat)) {
    if (Array.isArray(messages) && messages.length > 0) out[key] = messages;
  }
  return out;
}

function parseClientId(clientId: string) {
  const parsed = clientIdSchema.safeParse(clientId);
  if (!parsed.success) notFound();
  return parsed.data;
}

/** Escape LIKE/ILIKE wildcards so user search is literal. */
function escapeIlike(term: string) {
  return term.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

function searchCondition(q: string | undefined): SQL | undefined {
  if (!q) return undefined;
  const pattern = `%${escapeIlike(q)}%`;
  return or(
    ilike(clients.name, pattern),
    ilike(clients.email, pattern),
    ilike(clients.phone, pattern),
    ilike(clients.instagram, pattern),
    ilike(clients.document, pattern),
  );
}

async function resolveLookupIds(
  orgId: string,
  fields: ClientFields,
  current?: { sourceId: string | null; categoryId: string | null },
): Promise<{ ok: true } | { ok: false; fieldErrors: ClientFieldErrors }> {
  const fieldErrors: ClientFieldErrors = {};

  if (fields.sourceId !== null) {
    const [row] = await db
      .select({ id: clientSources.id, archivedAt: clientSources.archivedAt })
      .from(clientSources)
      .where(and(eq(clientSources.id, fields.sourceId), eq(clientSources.organizationId, orgId)))
      .limit(1);
    const keepCurrentArchived = current?.sourceId === fields.sourceId;
    if (!row || (row.archivedAt !== null && !keepCurrentArchived)) {
      fieldErrors.sourceId = ["Origem inválida"];
    }
  }

  if (fields.categoryId !== null) {
    const [row] = await db
      .select({ id: clientCategories.id, archivedAt: clientCategories.archivedAt })
      .from(clientCategories)
      .where(and(eq(clientCategories.id, fields.categoryId), eq(clientCategories.organizationId, orgId)))
      .limit(1);
    const keepCurrentArchived = current?.categoryId === fields.categoryId;
    if (!row || (row.archivedAt !== null && !keepCurrentArchived)) {
      fieldErrors.categoryId = ["Categoria inválida"];
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors };
  }
  return { ok: true };
}

function clientLookupJoins() {
  return {
    source: and(eq(clients.sourceId, clientSources.id), eq(clientSources.organizationId, clients.organizationId)),
    category: and(eq(clients.categoryId, clientCategories.id), eq(clientCategories.organizationId, clients.organizationId)),
  };
}

export async function listClients(slug: string, filters: ListClientsFiltersInput = {}) {
  const { org } = await requireOrg(slug);
  const parsed = listFiltersSchema.safeParse(filters);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: "Filtros inválidos",
      fieldErrors: fieldErrorsFromZod(parsed.error),
      items: [] as ClientRow[],
      total: 0,
      page: 1,
      pageSize: CLIENTS_PAGE_SIZE,
      pageCount: 0,
    };
  }

  const { page, q, tag, status, sourceId, categoryId } = parsed.data;
  const archivedClause =
    status === "archived" ? isNotNull(clients.archivedAt) : isNull(clients.archivedAt);
  const where = and(
    eq(clients.organizationId, org.id),
    archivedClause,
    searchCondition(q),
    tag ? arrayContains(clients.tags, [tag]) : undefined,
    sourceId ? eq(clients.sourceId, sourceId) : undefined,
    categoryId ? eq(clients.categoryId, categoryId) : undefined,
  );

  const [{ value: total }] = await db.select({ value: count() }).from(clients).where(where);
  const totalNum = Number(total);
  const pageCount = totalNum === 0 ? 0 : Math.ceil(totalNum / CLIENTS_PAGE_SIZE);
  const safePage = pageCount === 0 ? 1 : Math.min(page, pageCount);
  const offset = (safePage - 1) * CLIENTS_PAGE_SIZE;

  const joins = clientLookupJoins();
  const items = await db
    .select(clientWithNames)
    .from(clients)
    .leftJoin(clientSources, joins.source)
    .leftJoin(clientCategories, joins.category)
    .where(where)
    .orderBy(desc(clients.createdAt), asc(clients.id))
    .limit(CLIENTS_PAGE_SIZE)
    .offset(offset);

  return {
    ok: true as const,
    items,
    total: totalNum,
    page: safePage,
    pageSize: CLIENTS_PAGE_SIZE,
    pageCount,
  };
}

/** Tags distintas usadas pelos clientes da org (ativos e arquivados), ordenadas. */
export async function listClientTags(slug: string): Promise<string[]> {
  const { org } = await requireOrg(slug);
  const rows = await db
    .selectDistinct({ tag: sql<string>`unnest(${clients.tags})` })
    .from(clients)
    .where(eq(clients.organizationId, org.id));
  return rows
    .map((r) => r.tag)
    .filter((t): t is string => typeof t === "string" && t.length > 0)
    .sort((a, b) => a.localeCompare(b, "pt-BR", { sensitivity: "base" }));
}

export async function getClient(slug: string, clientId: string): Promise<ClientRow> {
  const { org } = await requireOrg(slug);
  const id = parseClientId(clientId);
  const joins = clientLookupJoins();

  const [row] = await db
    .select(clientWithNames)
    .from(clients)
    .leftJoin(clientSources, joins.source)
    .leftJoin(clientCategories, joins.category)
    .where(and(eq(clients.id, id), eq(clients.organizationId, org.id)))
    .limit(1);

  if (!row) notFound();
  return row;
}

export async function createClient(slug: string, data: unknown): Promise<ClientMutationResult> {
  const { org } = await requireOrg(slug);
  const parsed = parseClientFields(data);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Dados inválidos",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const fields: ClientFields = parsed.data;
  const resolved = await resolveLookupIds(org.id, fields);
  if (!resolved.ok) {
    return { ok: false, error: "Dados inválidos", fieldErrors: resolved.fieldErrors };
  }

  const now = new Date();
  const [row] = await db
    .insert(clients)
    .values({
      ...fields,
      organizationId: org.id,
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
    })
    .returning({ id: clients.id });

  if (!row) return { ok: false, error: "Não foi possível criar o cliente" };
  return { ok: true, id: row.id };
}

export async function updateClient(
  slug: string,
  clientId: string,
  data: unknown,
): Promise<ClientMutationResult> {
  const { org } = await requireOrg(slug);
  const id = parseClientId(clientId);
  const parsed = parseClientFields(data);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Dados inválidos",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const [existing] = await db
    .select({ sourceId: clients.sourceId, categoryId: clients.categoryId })
    .from(clients)
    .where(and(eq(clients.id, id), eq(clients.organizationId, org.id)))
    .limit(1);

  if (!existing) notFound();

  const fields = parsed.data;
  const resolved = await resolveLookupIds(org.id, fields, existing);
  if (!resolved.ok) {
    return { ok: false, error: "Dados inválidos", fieldErrors: resolved.fieldErrors };
  }

  const now = new Date();
  const updated = await db
    .update(clients)
    .set({
      ...fields,
      updatedAt: now,
      // organizationId fica de fora: o schema strict não aceita e nunca movemos tenants
    })
    .where(and(eq(clients.id, id), eq(clients.organizationId, org.id)))
    .returning({ id: clients.id });

  if (updated.length === 0) notFound();
  return { ok: true, id: updated[0]!.id };
}

export async function archiveClient(slug: string, clientId: string): Promise<{ id: string }> {
  const { org } = await requireOrg(slug);
  const id = parseClientId(clientId);
  const now = new Date();

  const updated = await db
    .update(clients)
    .set({ archivedAt: now, updatedAt: now })
    .where(and(eq(clients.id, id), eq(clients.organizationId, org.id)))
    .returning({ id: clients.id });

  if (updated.length === 0) notFound();
  return { id: updated[0]!.id };
}

export async function restoreClient(slug: string, clientId: string): Promise<{ id: string }> {
  const { org } = await requireOrg(slug);
  const id = parseClientId(clientId);
  const now = new Date();

  const updated = await db
    .update(clients)
    .set({ archivedAt: null, updatedAt: now })
    .where(and(eq(clients.id, id), eq(clients.organizationId, org.id)))
    .returning({ id: clients.id });

  if (updated.length === 0) notFound();
  return { id: updated[0]!.id };
}

/** Exported for tests / callers that need the raw page size constant already above. */
export const _clientsListFiltersSchema = listFiltersSchema;
