import "server-only";

import { and, asc, desc, eq, inArray, isNotNull, isNull, max, ne } from "drizzle-orm";
import { notFound } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import {
  clients,
  contractClauses,
  contracts,
  contractTemplateClauses,
  contractTemplates,
  quotes,
} from "@/db/schema";
import { requireOrg } from "@/lib/auth/org";
import {
  cancelPendingReceivablesForContract,
  createReceivablesForSignedContract,
} from "@/lib/finance";
import { buildPlaceholderValues, renderClause } from "@/lib/contracts/placeholders";
import {
  parseContractDraftFields,
  parseTemplateFields,
  type ClauseFields,
} from "@/lib/contracts/validation";

export type ContractRow = typeof contracts.$inferSelect;
export type ContractClauseRow = typeof contractClauses.$inferSelect;
export type ContractTemplateRow = typeof contractTemplates.$inferSelect;
export type ContractTemplateClauseRow = typeof contractTemplateClauses.$inferSelect;
export type ContractWithClauses = { contract: ContractRow; clauses: ContractClauseRow[] };
export type ContractTemplateWithClauses = {
  template: ContractTemplateRow;
  clauses: ContractTemplateClauseRow[];
};

export type ContractFieldErrors = Record<string, string[]>;

export type ContractMutationResult =
  | { ok: true; id: string }
  | { ok: false; error: string; fieldErrors?: ContractFieldErrors };

export type ListContractsOptions = {
  /** false (default) = archived_at IS NULL; true = archived_at IS NOT NULL */
  archived?: boolean;
};

/** Transaction handle accepted by createContractFromQuote (so accept + contract can share one). */
export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

const contractIdSchema = z.uuid("ID de contrato inválido");
const quoteIdSchema = z.uuid("ID de orçamento inválido");
const clientIdSchema = z.uuid("ID de cliente inválido");

const OPEN_QUOTE_INDEX = "contracts_open_quote_idx";
const MAX_NUMBER_ATTEMPTS = 3;

const QUOTE_NOT_ACCEPTED = "Só é possível gerar contrato de um orçamento aceito";
const CONTRACT_ALREADY_EXISTS = "Este orçamento já tem um contrato";
const NUMBER_CONFLICT = "Não foi possível gerar o número do contrato. Tente de novo.";
const INVALID_CLIENT = "Cliente inválido";
const DRAFT_ONLY = "Só é possível editar um contrato em rascunho";
const ARCHIVED_STATUS = "Não é possível alterar o status de um contrato arquivado";
const SEND_ONLY_DRAFT = "Só é possível enviar um contrato em rascunho";
const SIGN_ONLY_SENT = "Só é possível marcar como assinado um contrato enviado";
const CANCEL_STATUS = "Só é possível cancelar um contrato em rascunho ou enviado";
const ARCHIVE_STATUS = "Só é possível arquivar um contrato em rascunho ou cancelado";
const DUPLICATE_TEMPLATE_NAME = "Já existe um modelo com esse nome";

function fieldErrorsFromZod(error: z.ZodError): ContractFieldErrors {
  const flat = error.flatten().fieldErrors as Record<string, string[] | undefined>;
  const out: ContractFieldErrors = {};
  for (const [key, messages] of Object.entries(flat)) {
    if (Array.isArray(messages) && messages.length > 0) out[key] = messages;
  }
  return out;
}

function parseContractId(contractId: string) {
  const parsed = contractIdSchema.safeParse(contractId);
  if (!parsed.success) notFound();
  return parsed.data;
}

function parseQuoteId(quoteId: string) {
  const parsed = quoteIdSchema.safeParse(quoteId);
  if (!parsed.success) notFound();
  return parsed.data;
}

function parseClientId(clientId: string) {
  const parsed = clientIdSchema.safeParse(clientId);
  if (!parsed.success) notFound();
  return parsed.data;
}

/** Postgres unique violation (23505), also when the driver wraps it in `cause`. */
function uniqueViolation(err: unknown): { constraint: string | null } | null {
  let current: unknown = err;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth++) {
    const e = current as { code?: string; constraint?: string; cause?: unknown };
    if (e.code === "23505") return { constraint: e.constraint ?? null };
    current = e.cause;
  }
  return null;
}

function toClauseColumns(
  orgId: string,
  parentKey: "templateId" | "contractId",
  parentId: string,
  clauses: ClauseFields[],
) {
  return clauses.map((clause, index) => ({
    [parentKey]: parentId,
    organizationId: orgId,
    sortOrder: index,
    title: clause.title,
    body: clause.body,
  }));
}

async function nextContractNumber(
  executor: Pick<typeof db, "select">,
  orgId: string,
) {
  const [row] = await executor
    .select({ maxNumber: max(contracts.number) })
    .from(contracts)
    .where(eq(contracts.organizationId, orgId));
  return (row?.maxNumber ?? 0) + 1;
}

// ---------------------------------------------------------------------------
// Modelo padrão da organização
// ---------------------------------------------------------------------------

export async function getDefaultTemplate(slug: string): Promise<ContractTemplateWithClauses | null> {
  const { org } = await requireOrg(slug);

  const [template] = await db
    .select()
    .from(contractTemplates)
    .where(
      and(
        eq(contractTemplates.organizationId, org.id),
        eq(contractTemplates.isDefault, true),
        isNull(contractTemplates.archivedAt),
      ),
    )
    .orderBy(desc(contractTemplates.updatedAt))
    .limit(1);

  if (!template) return null;

  const clauses = await db
    .select()
    .from(contractTemplateClauses)
    .where(
      and(
        eq(contractTemplateClauses.templateId, template.id),
        eq(contractTemplateClauses.organizationId, org.id),
      ),
    )
    .orderBy(asc(contractTemplateClauses.sortOrder));

  return { template, clauses };
}

export async function saveDefaultTemplate(
  slug: string,
  data: unknown,
): Promise<ContractMutationResult> {
  const { org } = await requireOrg(slug);
  const parsed = parseTemplateFields(data);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Dados inválidos",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const fields = parsed.data;
  const now = new Date();

  try {
    const id = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: contractTemplates.id })
        .from(contractTemplates)
        .where(
          and(
            eq(contractTemplates.organizationId, org.id),
            eq(contractTemplates.isDefault, true),
            isNull(contractTemplates.archivedAt),
          ),
        )
        .orderBy(desc(contractTemplates.updatedAt))
        .limit(1);

      let templateId: string;
      if (existing) {
        templateId = existing.id;
        await tx
          .update(contractTemplates)
          .set({ name: fields.name, updatedAt: now })
          .where(and(eq(contractTemplates.id, templateId), eq(contractTemplates.organizationId, org.id)));
        await tx
          .delete(contractTemplateClauses)
          .where(
            and(
              eq(contractTemplateClauses.templateId, templateId),
              eq(contractTemplateClauses.organizationId, org.id),
            ),
          );
      } else {
        const [created] = await tx
          .insert(contractTemplates)
          .values({
            organizationId: org.id,
            name: fields.name,
            isDefault: true,
            createdAt: now,
            updatedAt: now,
            archivedAt: null,
          })
          .returning({ id: contractTemplates.id });
        if (!created) throw new Error("TEMPLATE_INSERT_FAILED");
        templateId = created.id;
      }

      // Só um modelo padrão por organização.
      await tx
        .update(contractTemplates)
        .set({ isDefault: false, updatedAt: now })
        .where(
          and(
            eq(contractTemplates.organizationId, org.id),
            eq(contractTemplates.isDefault, true),
            ne(contractTemplates.id, templateId),
          ),
        );

      await tx
        .insert(contractTemplateClauses)
        .values(toClauseColumns(org.id, "templateId", templateId, fields.clauses) as (typeof contractTemplateClauses.$inferInsert)[]);

      return templateId;
    });

    return { ok: true, id };
  } catch (err) {
    if (uniqueViolation(err)) {
      return {
        ok: false,
        error: DUPLICATE_TEMPLATE_NAME,
        fieldErrors: { name: [DUPLICATE_TEMPLATE_NAME] },
      };
    }
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Leitura de contratos
// ---------------------------------------------------------------------------

export async function listContracts(
  slug: string,
  options: ListContractsOptions = {},
): Promise<ContractRow[]> {
  const { org } = await requireOrg(slug);
  const archivedClause = options.archived
    ? isNotNull(contracts.archivedAt)
    : isNull(contracts.archivedAt);

  return db
    .select()
    .from(contracts)
    .where(and(eq(contracts.organizationId, org.id), archivedClause))
    .orderBy(desc(contracts.createdAt), desc(contracts.number));
}

export async function getContract(slug: string, contractId: string): Promise<ContractWithClauses> {
  const { org } = await requireOrg(slug);
  const id = parseContractId(contractId);

  const [contract] = await db
    .select()
    .from(contracts)
    .where(and(eq(contracts.id, id), eq(contracts.organizationId, org.id)))
    .limit(1);

  if (!contract) notFound();

  const clauses = await db
    .select()
    .from(contractClauses)
    .where(and(eq(contractClauses.contractId, id), eq(contractClauses.organizationId, org.id)))
    .orderBy(asc(contractClauses.sortOrder));

  return { contract, clauses };
}

/** Org-scoped number of the quote this contract was generated from. Missing/foreign quote => null (does not notFound). */
export async function getSourceQuoteNumber(slug: string, quoteId: string): Promise<number | null> {
  const { org } = await requireOrg(slug);
  const parsed = quoteIdSchema.safeParse(quoteId);
  if (!parsed.success) return null;

  const [row] = await db
    .select({ number: quotes.number })
    .from(quotes)
    .where(and(eq(quotes.id, parsed.data), eq(quotes.organizationId, org.id)))
    .limit(1);
  return row?.number ?? null;
}

/** Contrato não cancelado de um orçamento (arquivado conta, pois ainda ocupa o orçamento). */
export async function getContractForQuote(
  slug: string,
  quoteId: string,
): Promise<ContractRow | null> {
  const { org } = await requireOrg(slug);
  const id = parseQuoteId(quoteId);

  const [row] = await db
    .select()
    .from(contracts)
    .where(
      and(
        eq(contracts.organizationId, org.id),
        eq(contracts.quoteId, id),
        ne(contracts.status, "cancelled"),
      ),
    )
    .limit(1);

  return row ?? null;
}

/**
 * Contratos não cancelados dos orçamentos informados, nesta org, numa consulta só.
 * Ids inválidos são ignorados; lista vazia devolve {}.
 */
export async function getOpenContractsByQuoteIds(
  slug: string,
  quoteIds: string[],
): Promise<Record<string, ContractRow>> {
  const { org } = await requireOrg(slug);
  const ids = [...new Set(quoteIds.filter((id) => quoteIdSchema.safeParse(id).success))];
  if (ids.length === 0) return {};

  const rows = await db
    .select()
    .from(contracts)
    .where(
      and(
        eq(contracts.organizationId, org.id),
        inArray(contracts.quoteId, ids),
        ne(contracts.status, "cancelled"),
      ),
    );

  return Object.fromEntries(rows.map((row) => [row.quoteId, row]));
}

/** Contratos de um cliente nesta org (ativos e arquivados). Id inválido => notFound. */
export async function listContractsForClient(
  slug: string,
  clientId: string,
): Promise<ContractRow[]> {
  const { org } = await requireOrg(slug);
  const id = parseClientId(clientId);

  return db
    .select()
    .from(contracts)
    .where(and(eq(contracts.organizationId, org.id), eq(contracts.clientId, id)))
    .orderBy(desc(contracts.createdAt), desc(contracts.number));
}

// ---------------------------------------------------------------------------
// Criação a partir de um orçamento aceito
// ---------------------------------------------------------------------------

/**
 * Cria um contrato em rascunho a partir de um orçamento ACEITO desta org.
 * Copia (snapshot) os dados do orçamento e renderiza as cláusulas do modelo padrão
 * (sem modelo => sem cláusulas). Com `tx`, participa da transação de quem chamou
 * (a tentativa roda num savepoint, então o retry do número continua funcionando).
 */
export async function createContractFromQuote(
  slug: string,
  quoteId: string,
  tx?: DbTransaction,
): Promise<ContractMutationResult> {
  const { org, user } = await requireOrg(slug);
  const id = parseQuoteId(quoteId);
  const reader = tx ?? db;

  const [quote] = await reader
    .select()
    .from(quotes)
    .where(and(eq(quotes.id, id), eq(quotes.organizationId, org.id)))
    .limit(1);

  if (!quote) notFound();
  if (quote.status !== "accepted") return { ok: false, error: QUOTE_NOT_ACCEPTED };

  const [existing] = await reader
    .select({ id: contracts.id })
    .from(contracts)
    .where(
      and(
        eq(contracts.organizationId, org.id),
        eq(contracts.quoteId, quote.id),
        ne(contracts.status, "cancelled"),
      ),
    )
    .limit(1);
  if (existing) return { ok: false, error: CONTRACT_ALREADY_EXISTS };

  const [client] = await reader
    .select({ id: clients.id, name: clients.name })
    .from(clients)
    .where(and(eq(clients.id, quote.clientId), eq(clients.organizationId, org.id)))
    .limit(1);
  if (!client) {
    return { ok: false, error: INVALID_CLIENT, fieldErrors: { clientId: [INVALID_CLIENT] } };
  }

  const [template] = await reader
    .select({ id: contractTemplates.id })
    .from(contractTemplates)
    .where(
      and(
        eq(contractTemplates.organizationId, org.id),
        eq(contractTemplates.isDefault, true),
        isNull(contractTemplates.archivedAt),
      ),
    )
    .orderBy(desc(contractTemplates.updatedAt))
    .limit(1);

  const templateClauses = template
    ? await reader
        .select()
        .from(contractTemplateClauses)
        .where(
          and(
            eq(contractTemplateClauses.templateId, template.id),
            eq(contractTemplateClauses.organizationId, org.id),
          ),
        )
        .orderBy(asc(contractTemplateClauses.sortOrder))
    : [];

  const values = buildPlaceholderValues({
    clientName: client.name,
    totalCents: quote.totalCents,
    eventDate: quote.eventDate,
  });
  const renderedClauses: ClauseFields[] = templateClauses.map((clause) => ({
    title: clause.title,
    body: renderClause(clause.body, values),
  }));

  const now = new Date();
  const runTransaction = <T>(fn: (trx: DbTransaction) => Promise<T>): Promise<T> =>
    (tx ?? db).transaction(fn as Parameters<typeof db.transaction>[0]) as Promise<T>;

  for (let attempt = 1; attempt <= MAX_NUMBER_ATTEMPTS; attempt++) {
    try {
      const created = await runTransaction(async (trx) => {
        const number = await nextContractNumber(trx, org.id);
        const [row] = await trx
          .insert(contracts)
          .values({
            organizationId: org.id,
            clientId: quote.clientId,
            quoteId: quote.id,
            createdBy: user.id,
            status: "draft",
            number,
            title: quote.title,
            notes: quote.notes,
            eventDate: quote.eventDate,
            validUntil: quote.validUntil,
            reservationPercent: quote.reservationPercent,
            cashDiscountPercent: quote.cashDiscountPercent,
            applyCashDiscount: quote.applyCashDiscount,
            travelCents: quote.travelCents,
            commercialNotes: quote.commercialNotes,
            storiesDeliveryDays: quote.storiesDeliveryDays,
            galleryDeliveryDays: quote.galleryDeliveryDays,
            alignmentDaysBefore: quote.alignmentDaysBefore,
            orgNameSnapshot: quote.orgNameSnapshot,
            clientNameSnapshot: client.name,
            subtotalCents: quote.subtotalCents,
            discountCents: quote.discountCents,
            totalCents: quote.totalCents,
            reservationCents: quote.reservationCents,
            createdAt: now,
            updatedAt: now,
            archivedAt: null,
          })
          .returning({ id: contracts.id });

        if (!row) throw new Error("CONTRACT_INSERT_FAILED");

        if (renderedClauses.length > 0) {
          await trx
            .insert(contractClauses)
            .values(
              toClauseColumns(org.id, "contractId", row.id, renderedClauses) as (typeof contractClauses.$inferInsert)[],
            );
        }
        return row;
      });

      return { ok: true, id: created.id };
    } catch (err) {
      const violation = uniqueViolation(err);
      if (!violation) throw err;
      if (violation.constraint === OPEN_QUOTE_INDEX) {
        return { ok: false, error: CONTRACT_ALREADY_EXISTS };
      }
      if (attempt < MAX_NUMBER_ATTEMPTS) continue;
      return { ok: false, error: NUMBER_CONFLICT };
    }
  }

  return { ok: false, error: NUMBER_CONFLICT };
}

// ---------------------------------------------------------------------------
// Edição do rascunho
// ---------------------------------------------------------------------------

export async function updateContractDraft(
  slug: string,
  contractId: string,
  data: unknown,
): Promise<ContractMutationResult> {
  const { org } = await requireOrg(slug);
  const id = parseContractId(contractId);
  const parsed = parseContractDraftFields(data);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Dados inválidos",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const [existing] = await db
    .select({ id: contracts.id, status: contracts.status })
    .from(contracts)
    .where(and(eq(contracts.id, id), eq(contracts.organizationId, org.id)))
    .limit(1);

  if (!existing) notFound();
  if (existing.status !== "draft") return { ok: false, error: DRAFT_ONLY };

  const fields = parsed.data;
  const now = new Date();

  await db.transaction(async (tx) => {
    const updated = await tx
      .update(contracts)
      .set({
        title: fields.title,
        notes: fields.notes,
        updatedAt: now,
        // organizationId, number, status, totais e datas ficam de fora
      })
      .where(
        and(eq(contracts.id, id), eq(contracts.organizationId, org.id), eq(contracts.status, "draft")),
      )
      .returning({ id: contracts.id });

    if (updated.length === 0) notFound();

    await tx
      .delete(contractClauses)
      .where(and(eq(contractClauses.contractId, id), eq(contractClauses.organizationId, org.id)));

    await tx
      .insert(contractClauses)
      .values(toClauseColumns(org.id, "contractId", id, fields.clauses) as (typeof contractClauses.$inferInsert)[]);
  });

  return { ok: true, id };
}

// ---------------------------------------------------------------------------
// Mudanças de status (só para frente) e arquivo
// ---------------------------------------------------------------------------

async function loadContractForStatus(slug: string, contractId: string) {
  const { org, user } = await requireOrg(slug);
  const id = parseContractId(contractId);
  const [existing] = await db
    .select({ id: contracts.id, status: contracts.status, archivedAt: contracts.archivedAt })
    .from(contracts)
    .where(and(eq(contracts.id, id), eq(contracts.organizationId, org.id)))
    .limit(1);

  if (!existing) notFound();
  return { org, user, id, existing };
}

export async function sendContract(slug: string, contractId: string): Promise<ContractMutationResult> {
  const { org, id, existing } = await loadContractForStatus(slug, contractId);
  if (existing.archivedAt) return { ok: false, error: ARCHIVED_STATUS };
  if (existing.status !== "draft") return { ok: false, error: SEND_ONLY_DRAFT };

  const now = new Date();
  const updated = await db
    .update(contracts)
    .set({ status: "sent", sentAt: now, updatedAt: now })
    .where(
      and(
        eq(contracts.id, id),
        eq(contracts.organizationId, org.id),
        eq(contracts.status, "draft"),
        isNull(contracts.archivedAt),
      ),
    )
    .returning({ id: contracts.id });

  if (updated.length === 0) notFound();
  return { ok: true, id: updated[0]!.id };
}

/** Registro manual interno: não é assinatura eletrônica nem confirmação de provedor. */
export async function markContractSigned(
  slug: string,
  contractId: string,
): Promise<ContractMutationResult> {
  const { org, user, id, existing } = await loadContractForStatus(slug, contractId);
  if (existing.archivedAt) return { ok: false, error: ARCHIVED_STATUS };
  if (existing.status !== "sent") return { ok: false, error: SIGN_ONLY_SENT };

  const now = new Date();
  const updated = await db.transaction(async (tx) => {
    const rows = await tx
      .update(contracts)
      .set({ status: "signed", signedAt: now, signedBy: user.id, updatedAt: now })
      .where(
        and(
          eq(contracts.id, id),
          eq(contracts.organizationId, org.id),
          eq(contracts.status, "sent"),
          isNull(contracts.archivedAt),
        ),
      )
      .returning({ id: contracts.id });

    if (rows.length === 0) notFound();

    const generated = await createReceivablesForSignedContract(slug, id, now, tx);
    if (!generated.ok) {
      throw new Error(generated.error);
    }
    return rows;
  });

  return { ok: true, id: updated[0]!.id };
}

export async function cancelContract(
  slug: string,
  contractId: string,
): Promise<ContractMutationResult> {
  const { org, id, existing } = await loadContractForStatus(slug, contractId);
  if (existing.archivedAt) return { ok: false, error: ARCHIVED_STATUS };
  if (existing.status !== "draft" && existing.status !== "sent") {
    return { ok: false, error: CANCEL_STATUS };
  }

  const now = new Date();
  const updated = await db.transaction(async (tx) => {
    const rows = await tx
      .update(contracts)
      .set({ status: "cancelled", cancelledAt: now, updatedAt: now })
      .where(
        and(
          eq(contracts.id, id),
          eq(contracts.organizationId, org.id),
          eq(contracts.status, existing.status),
          isNull(contracts.archivedAt),
        ),
      )
      .returning({ id: contracts.id });

    if (rows.length === 0) notFound();
    await cancelPendingReceivablesForContract(slug, id, tx);
    return rows;
  });

  return { ok: true, id: updated[0]!.id };
}

export async function archiveContract(
  slug: string,
  contractId: string,
): Promise<ContractMutationResult> {
  const { org } = await requireOrg(slug);
  const id = parseContractId(contractId);

  const [existing] = await db
    .select({ id: contracts.id, status: contracts.status })
    .from(contracts)
    .where(and(eq(contracts.id, id), eq(contracts.organizationId, org.id)))
    .limit(1);

  if (!existing) notFound();
  if (existing.status !== "draft" && existing.status !== "cancelled") {
    return { ok: false, error: ARCHIVE_STATUS };
  }

  const now = new Date();
  const updated = await db
    .update(contracts)
    .set({ archivedAt: now, updatedAt: now })
    .where(and(eq(contracts.id, id), eq(contracts.organizationId, org.id)))
    .returning({ id: contracts.id });

  if (updated.length === 0) notFound();
  return { ok: true, id: updated[0]!.id };
}

export async function restoreContract(slug: string, contractId: string): Promise<{ id: string }> {
  const { org } = await requireOrg(slug);
  const id = parseContractId(contractId);
  const now = new Date();

  const updated = await db
    .update(contracts)
    .set({ archivedAt: null, updatedAt: now })
    .where(and(eq(contracts.id, id), eq(contracts.organizationId, org.id)))
    .returning({ id: contracts.id });

  if (updated.length === 0) notFound();
  return { id: updated[0]!.id };
}
