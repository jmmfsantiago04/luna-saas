import "server-only";

import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { notFound } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { clientCategories, clientSources } from "@/db/schema";
import { requireOrg } from "@/lib/auth/org";
import { parseLookupFields } from "@/lib/clients/lookup-validation";

export type LookupRow = {
  id: string;
  name: string;
  sortOrder: number;
  createdAt: Date;
  archivedAt: Date | null;
};

export type LookupFieldErrors = Record<string, string[]>;

export type LookupMutationResult =
  | { ok: true; id: string }
  | { ok: false; error: string; fieldErrors?: LookupFieldErrors };

function fieldErrorsFromZod(error: z.ZodError): LookupFieldErrors {
  const flat = error.flatten().fieldErrors as Record<string, string[] | undefined>;
  const out: LookupFieldErrors = {};
  for (const [key, messages] of Object.entries(flat)) {
    if (Array.isArray(messages) && messages.length > 0) out[key] = messages;
  }
  return out;
}

function isUniqueViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && "code" in err && (err as { code: string }).code === "23505";
}

const lookupIdSchema = z.uuid();

function parseLookupId(id: string) {
  const parsed = lookupIdSchema.safeParse(id);
  if (!parsed.success) notFound();
  return parsed.data;
}

type LookupTable = typeof clientSources | typeof clientCategories;

const KINDS = {
  source: {
    table: clientSources,
    alreadyExists: "Já existe uma origem com esse nome",
    notCreated: "Não foi possível criar a origem",
  },
  category: {
    table: clientCategories,
    alreadyExists: "Já existe uma categoria com esse nome",
    notCreated: "Não foi possível criar a categoria",
  },
} as const;

async function listLookups(
  slug: string,
  table: LookupTable,
  options: { includeArchived?: boolean } = {},
): Promise<LookupRow[]> {
  const { org } = await requireOrg(slug);
  const includeArchived = options.includeArchived === true;
  const where = includeArchived
    ? eq(table.organizationId, org.id)
    : and(eq(table.organizationId, org.id), isNull(table.archivedAt));

  return db
    .select({
      id: table.id,
      name: table.name,
      sortOrder: table.sortOrder,
      createdAt: table.createdAt,
      archivedAt: table.archivedAt,
    })
    .from(table)
    .where(where)
    .orderBy(asc(table.archivedAt), asc(table.sortOrder), asc(table.name));
}

async function createLookup(
  slug: string,
  data: unknown,
  kind: keyof typeof KINDS,
): Promise<LookupMutationResult> {
  const { org } = await requireOrg(slug);
  const parsed = parseLookupFields(data);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Dados inválidos",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const { name } = parsed.data;
  const { table, alreadyExists, notCreated } = KINDS[kind];

  const [dup] = await db
    .select({ id: table.id })
    .from(table)
    .where(and(eq(table.organizationId, org.id), sql`lower(${table.name}) = ${name.toLowerCase()}`))
    .limit(1);

  if (dup) {
    return {
      ok: false,
      error: alreadyExists,
      fieldErrors: { name: [alreadyExists] },
    };
  }

  try {
    const [row] = await db
      .insert(table)
      .values({
        organizationId: org.id,
        name,
      })
      .returning({ id: table.id });

    if (!row) return { ok: false, error: notCreated };
    return { ok: true, id: row.id };
  } catch (err) {
    if (isUniqueViolation(err)) {
      return {
        ok: false,
        error: alreadyExists,
        fieldErrors: { name: [alreadyExists] },
      };
    }
    throw err;
  }
}

async function archiveLookup(slug: string, id: string, table: LookupTable): Promise<{ id: string }> {
  const { org } = await requireOrg(slug);
  const lookupId = parseLookupId(id);
  const now = new Date();

  const updated = await db
    .update(table)
    .set({ archivedAt: now })
    .where(and(eq(table.id, lookupId), eq(table.organizationId, org.id)))
    .returning({ id: table.id });

  if (updated.length === 0) notFound();
  return { id: updated[0]!.id };
}

export async function listClientSources(slug: string, options?: { includeArchived?: boolean }) {
  return listLookups(slug, clientSources, options);
}

export async function listClientCategories(slug: string, options?: { includeArchived?: boolean }) {
  return listLookups(slug, clientCategories, options);
}

export async function createClientSource(slug: string, data: unknown) {
  return createLookup(slug, data, "source");
}

export async function createClientCategory(slug: string, data: unknown) {
  return createLookup(slug, data, "category");
}

export async function archiveClientSource(slug: string, id: string) {
  return archiveLookup(slug, id, clientSources);
}

export async function archiveClientCategory(slug: string, id: string) {
  return archiveLookup(slug, id, clientCategories);
}
