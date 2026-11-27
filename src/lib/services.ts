import "server-only";

import { and, asc, eq, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { notFound } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { services } from "@/db/schema";
import { requireOrg } from "@/lib/auth/org";
import { parseServiceFields, type ServiceFields } from "@/lib/services/validation";

export type ServiceRow = typeof services.$inferSelect;

export type ServiceFieldErrors = Record<string, string[]>;

export type ServiceMutationResult =
  | { ok: true; id: string }
  | { ok: false; error: string; fieldErrors?: ServiceFieldErrors };

const DUPLICATE_NAME = "Já existe um serviço com esse nome";

const serviceIdSchema = z.uuid("ID de serviço inválido");

function fieldErrorsFromZod(error: z.ZodError): ServiceFieldErrors {
  const flat = error.flatten().fieldErrors as Record<string, string[] | undefined>;
  const out: ServiceFieldErrors = {};
  for (const [key, messages] of Object.entries(flat)) {
    if (Array.isArray(messages) && messages.length > 0) out[key] = messages;
  }
  return out;
}

function parseServiceId(serviceId: string) {
  const parsed = serviceIdSchema.safeParse(serviceId);
  if (!parsed.success) notFound();
  return parsed.data;
}

function isUniqueViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && "code" in err && (err as { code: string }).code === "23505";
}

function toServiceColumns(fields: ServiceFields) {
  return {
    name: fields.name,
    description: fields.description,
    durationMinutes: fields.durationHours * 60,
    priceCents: fields.priceCents,
    extraHourPriceCents: fields.extraHourPriceCents,
    plusTravel: fields.plusTravel,
    deliverables: fields.deliverables,
  };
}

async function findDuplicateName(orgId: string, name: string, exceptId?: string) {
  const [dup] = await db
    .select({ id: services.id })
    .from(services)
    .where(
      and(
        eq(services.organizationId, orgId),
        sql`lower(${services.name}) = lower(${name})`,
        exceptId ? ne(services.id, exceptId) : undefined,
      ),
    )
    .limit(1);
  return dup;
}

export type ListServicesOptions = {
  /** active (default) = archived_at IS NULL; archived = archived_at IS NOT NULL */
  status?: "active" | "archived";
};

export async function listServices(
  slug: string,
  options: ListServicesOptions = {},
): Promise<ServiceRow[]> {
  const { org } = await requireOrg(slug);
  const status = options.status === "archived" ? "archived" : "active";
  const archivedClause =
    status === "archived" ? isNotNull(services.archivedAt) : isNull(services.archivedAt);

  return db
    .select()
    .from(services)
    .where(and(eq(services.organizationId, org.id), archivedClause))
    .orderBy(asc(services.sortOrder), asc(services.name));
}

export async function getService(slug: string, serviceId: string): Promise<ServiceRow> {
  const { org } = await requireOrg(slug);
  const id = parseServiceId(serviceId);

  const [row] = await db
    .select()
    .from(services)
    .where(and(eq(services.id, id), eq(services.organizationId, org.id)))
    .limit(1);

  if (!row) notFound();
  return row;
}

export async function createService(slug: string, data: unknown): Promise<ServiceMutationResult> {
  const { org } = await requireOrg(slug);
  const parsed = parseServiceFields(data);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Dados inválidos",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const fields = parsed.data;
  const dup = await findDuplicateName(org.id, fields.name);
  if (dup) {
    return {
      ok: false,
      error: DUPLICATE_NAME,
      fieldErrors: { name: [DUPLICATE_NAME] },
    };
  }

  const now = new Date();
  try {
    const [row] = await db
      .insert(services)
      .values({
        ...toServiceColumns(fields),
        organizationId: org.id,
        createdAt: now,
        updatedAt: now,
        archivedAt: null,
      })
      .returning({ id: services.id });

    if (!row) return { ok: false, error: "Não foi possível criar o serviço" };
    return { ok: true, id: row.id };
  } catch (err) {
    if (isUniqueViolation(err)) {
      return {
        ok: false,
        error: DUPLICATE_NAME,
        fieldErrors: { name: [DUPLICATE_NAME] },
      };
    }
    throw err;
  }
}

export async function updateService(
  slug: string,
  serviceId: string,
  data: unknown,
): Promise<ServiceMutationResult> {
  const { org } = await requireOrg(slug);
  const id = parseServiceId(serviceId);
  const parsed = parseServiceFields(data);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Dados inválidos",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const [existing] = await db
    .select({ id: services.id })
    .from(services)
    .where(and(eq(services.id, id), eq(services.organizationId, org.id)))
    .limit(1);

  if (!existing) notFound();

  const fields = parsed.data;
  const dup = await findDuplicateName(org.id, fields.name, id);
  if (dup) {
    return {
      ok: false,
      error: DUPLICATE_NAME,
      fieldErrors: { name: [DUPLICATE_NAME] },
    };
  }

  const now = new Date();
  try {
    const updated = await db
      .update(services)
      .set({
        ...toServiceColumns(fields),
        updatedAt: now,
        // organizationId fica de fora: o schema strict não aceita e nunca movemos tenants
      })
      .where(and(eq(services.id, id), eq(services.organizationId, org.id)))
      .returning({ id: services.id });

    if (updated.length === 0) notFound();
    return { ok: true, id: updated[0]!.id };
  } catch (err) {
    if (isUniqueViolation(err)) {
      return {
        ok: false,
        error: DUPLICATE_NAME,
        fieldErrors: { name: [DUPLICATE_NAME] },
      };
    }
    throw err;
  }
}

export async function archiveService(slug: string, serviceId: string): Promise<{ id: string }> {
  const { org } = await requireOrg(slug);
  const id = parseServiceId(serviceId);
  const now = new Date();

  const updated = await db
    .update(services)
    .set({ archivedAt: now, updatedAt: now })
    .where(and(eq(services.id, id), eq(services.organizationId, org.id)))
    .returning({ id: services.id });

  if (updated.length === 0) notFound();
  return { id: updated[0]!.id };
}

export async function restoreService(slug: string, serviceId: string): Promise<{ id: string }> {
  const { org } = await requireOrg(slug);
  const id = parseServiceId(serviceId);
  const now = new Date();

  const updated = await db
    .update(services)
    .set({ archivedAt: null, updatedAt: now })
    .where(and(eq(services.id, id), eq(services.organizationId, org.id)))
    .returning({ id: services.id });

  if (updated.length === 0) notFound();
  return { id: updated[0]!.id };
}
