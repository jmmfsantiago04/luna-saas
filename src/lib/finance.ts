import "server-only";

import { and, asc, eq, lt, type SQL } from "drizzle-orm";
import { notFound } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { clients, contracts, receivables } from "@/db/schema";
import { requireOrg } from "@/lib/auth/org";
import {
  assertTransition,
  ReceivableStatusError,
  todayDateOnly,
  type ReceivableStatus,
} from "@/lib/finance/status";
import {
  buildInstallments,
  InstallmentPlanError,
  signingDueDates,
} from "@/lib/finance/installments";
import {
  buildMonthlyAnalytics,
  cumulativeReceived,
  listMonthKeys,
  receivedByClient,
  receivedByPaymentMethod,
  type AnalyticsPeriod,
  type MonthlyBucket,
} from "@/lib/finance/analytics";
import {
  summarizeReceivableRows,
  type ReceivableTotals,
} from "@/lib/finance/totals";
import {
  parseMarkReceivablePaid,
  parseUpdateReceivableDueDate,
  type ReceivablePaymentMethod,
} from "@/lib/finance/validation";

export type { ReceivableTotals } from "@/lib/finance/totals";
export { summarizeReceivableRows } from "@/lib/finance/totals";

/** Same shape as contracts.DbTransaction; defined here to avoid a circular import of contracts.ts. */
export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type ReceivableRow = typeof receivables.$inferSelect;

export type ReceivableFieldErrors = Record<string, string[]>;

export type ReceivableMutationResult =
  | { ok: true; id: string }
  | { ok: false; error: string; fieldErrors?: ReceivableFieldErrors };

export type ListReceivablesOptions = {
  status?: ReceivableStatus;
  /** Pendente e vencimento anterior a hoje (YYYY-MM-DD em America/Bahia). */
  overdue?: boolean;
  clientId?: string;
  contractId?: string;
  quoteId?: string;
};

export type ReceivableListItem = ReceivableRow & {
  clientName: string;
  contractNumber: number;
};

export type ReceivableClientOption = { id: string; name: string };

const PENDING_ONLY_DUE_DATE = "Só é possível alterar o vencimento de uma parcela pendente";

function fieldErrorsFromZod(error: z.ZodError): ReceivableFieldErrors {
  const flat = error.flatten().fieldErrors as Record<string, string[] | undefined>;
  const out: ReceivableFieldErrors = {};
  for (const [key, messages] of Object.entries(flat)) {
    if (Array.isArray(messages) && messages.length > 0) out[key] = messages;
  }
  return out;
}

function parseUuidOr404(value: string, message: string) {
  const parsed = z.uuid(message).safeParse(value);
  if (!parsed.success) notFound();
  return parsed.data;
}

async function loadReceivable(slug: string, receivableId: string) {
  const { org } = await requireOrg(slug);
  const id = parseUuidOr404(receivableId, "ID de parcela inválido");
  const [existing] = await db
    .select()
    .from(receivables)
    .where(and(eq(receivables.id, id), eq(receivables.organizationId, org.id)))
    .limit(1);
  if (!existing) notFound();
  return { org, id, existing };
}

function transitionResult(status: ReceivableStatus, action: "markPaid" | "undoPaid" | "cancel") {
  try {
    assertTransition(status, action);
    return null;
  } catch (err) {
    if (err instanceof ReceivableStatusError) return { ok: false as const, error: err.message };
    throw err;
  }
}

function receivableFilters(orgId: string, options: ListReceivablesOptions): SQL[] {
  const conditions: SQL[] = [eq(receivables.organizationId, orgId)];
  if (options.status) conditions.push(eq(receivables.status, options.status));
  if (options.clientId) {
    conditions.push(eq(receivables.clientId, parseUuidOr404(options.clientId, "ID de cliente inválido")));
  }
  if (options.contractId) {
    conditions.push(eq(receivables.contractId, parseUuidOr404(options.contractId, "ID de contrato inválido")));
  }
  if (options.quoteId) {
    conditions.push(eq(receivables.quoteId, parseUuidOr404(options.quoteId, "ID de orçamento inválido")));
  }
  if (options.overdue) {
    conditions.push(eq(receivables.status, "pending"));
    conditions.push(lt(receivables.dueDate, todayDateOnly()));
  }
  return conditions;
}

export async function listReceivables(
  slug: string,
  options: ListReceivablesOptions = {},
): Promise<ReceivableRow[]> {
  const { org } = await requireOrg(slug);
  return db
    .select()
    .from(receivables)
    .where(and(...receivableFilters(org.id, options)))
    .orderBy(asc(receivables.dueDate), asc(receivables.position));
}

/** Parcelas de um cliente nesta org. Id inválido => notFound. */
export async function listReceivablesForClient(
  slug: string,
  clientId: string,
): Promise<ReceivableRow[]> {
  return listReceivables(slug, { clientId });
}

export async function getReceivable(slug: string, receivableId: string): Promise<ReceivableRow> {
  const { existing } = await loadReceivable(slug, receivableId);
  return existing;
}

export async function updateReceivableDueDate(
  slug: string,
  receivableId: string,
  data: unknown,
): Promise<ReceivableMutationResult> {
  const { org, id, existing } = await loadReceivable(slug, receivableId);
  const parsed = parseUpdateReceivableDueDate(data);
  if (!parsed.success) {
    return { ok: false, error: "Dados inválidos", fieldErrors: fieldErrorsFromZod(parsed.error) };
  }
  if (existing.status !== "pending") {
    return { ok: false, error: PENDING_ONLY_DUE_DATE };
  }

  const now = new Date();
  const updated = await db
    .update(receivables)
    .set({ dueDate: parsed.data.dueDate, updatedAt: now })
    .where(
      and(
        eq(receivables.id, id),
        eq(receivables.organizationId, org.id),
        eq(receivables.status, "pending"),
      ),
    )
    .returning({ id: receivables.id });

  if (updated.length === 0) notFound();
  return { ok: true, id: updated[0]!.id };
}

export async function markReceivablePaid(
  slug: string,
  receivableId: string,
  data: unknown = {},
): Promise<ReceivableMutationResult> {
  const { org, id, existing } = await loadReceivable(slug, receivableId);
  const parsed = parseMarkReceivablePaid(data);
  if (!parsed.success) {
    return { ok: false, error: "Dados inválidos", fieldErrors: fieldErrorsFromZod(parsed.error) };
  }
  const denied = transitionResult(existing.status, "markPaid");
  if (denied) return denied;

  const now = new Date();
  const updated = await db
    .update(receivables)
    .set({
      status: "paid",
      paidAt: now,
      paymentMethod: parsed.data.paymentMethod ?? null,
      updatedAt: now,
    })
    .where(
      and(eq(receivables.id, id), eq(receivables.organizationId, org.id), eq(receivables.status, "pending")),
    )
    .returning({ id: receivables.id });

  if (updated.length === 0) notFound();
  return { ok: true, id: updated[0]!.id };
}

export async function undoReceivablePaid(
  slug: string,
  receivableId: string,
): Promise<ReceivableMutationResult> {
  const { org, id, existing } = await loadReceivable(slug, receivableId);
  const denied = transitionResult(existing.status, "undoPaid");
  if (denied) return denied;

  const now = new Date();
  const updated = await db
    .update(receivables)
    .set({
      status: "pending",
      paidAt: null,
      paymentMethod: null,
      updatedAt: now,
    })
    .where(
      and(eq(receivables.id, id), eq(receivables.organizationId, org.id), eq(receivables.status, "paid")),
    )
    .returning({ id: receivables.id });

  if (updated.length === 0) notFound();
  return { ok: true, id: updated[0]!.id };
}

export async function cancelReceivable(
  slug: string,
  receivableId: string,
): Promise<ReceivableMutationResult> {
  const { org, id, existing } = await loadReceivable(slug, receivableId);
  const denied = transitionResult(existing.status, "cancel");
  if (denied) return denied;

  const now = new Date();
  const updated = await db
    .update(receivables)
    .set({ status: "cancelled", cancelledAt: now, updatedAt: now })
    .where(
      and(eq(receivables.id, id), eq(receivables.organizationId, org.id), eq(receivables.status, "pending")),
    )
    .returning({ id: receivables.id });

  if (updated.length === 0) notFound();
  return { ok: true, id: updated[0]!.id };
}

function uniqueViolation(err: unknown): { constraint: string | null } | null {
  let current: unknown = err;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth++) {
    const e = current as { code?: string; constraint?: string; cause?: unknown };
    if (e.code === "23505") return { constraint: e.constraint ?? null };
    current = e.cause;
  }
  return null;
}

/**
 * Creates pending receivables from the signed contract snapshot.
 * Idempotent: if any receivable already exists for this contract+org, this is a no-op.
 * Unique (contract_id, position) is a second safety net (Postgres 23505).
 */
export async function createReceivablesForSignedContract(
  slug: string,
  contractId: string,
  signedOn: Date,
  tx?: DbTransaction,
): Promise<{ ok: true; created: number } | { ok: false; error: string }> {
  const { org } = await requireOrg(slug);
  const id = parseUuidOr404(contractId, "ID de contrato inválido");
  const exec = tx ?? db;

  const [contract] = await exec
    .select({
      id: contracts.id,
      clientId: contracts.clientId,
      quoteId: contracts.quoteId,
      totalCents: contracts.totalCents,
      reservationCents: contracts.reservationCents,
      eventDate: contracts.eventDate,
    })
    .from(contracts)
    .where(and(eq(contracts.id, id), eq(contracts.organizationId, org.id)))
    .limit(1);

  if (!contract) notFound();

  const [already] = await exec
    .select({ id: receivables.id })
    .from(receivables)
    .where(and(eq(receivables.contractId, contract.id), eq(receivables.organizationId, org.id)))
    .limit(1);
  if (already) return { ok: true, created: 0 };

  const signedOnDateOnly = todayDateOnly(signedOn);
  const { reservationDueDate, balanceDueDate } = signingDueDates(
    signedOnDateOnly,
    contract.eventDate,
  );

  let plan;
  try {
    plan = buildInstallments({
      totalCents: contract.totalCents,
      reservationCents: contract.reservationCents,
      reservationDueDate,
      balanceDueDate,
    });
  } catch (err) {
    if (err instanceof InstallmentPlanError) return { ok: false, error: err.message };
    throw err;
  }

  try {
    const inserted = await exec
      .insert(receivables)
      .values(
        plan.map((item) => ({
          organizationId: org.id,
          clientId: contract.clientId,
          contractId: contract.id,
          quoteId: contract.quoteId,
          label: item.label,
          position: item.position,
          amountCents: item.amountCents,
          dueDate: item.dueDate,
          status: "pending" as const,
          createdAt: signedOn,
          updatedAt: signedOn,
        })),
      )
      .returning({ id: receivables.id });
    return { ok: true, created: inserted.length };
  } catch (err) {
    if (uniqueViolation(err)) return { ok: true, created: 0 };
    throw err;
  }
}

/** Cancels only pending receivables of this contract in this org. Paid rows stay paid. */
export async function cancelPendingReceivablesForContract(
  slug: string,
  contractId: string,
  tx?: DbTransaction,
): Promise<{ ok: true; cancelled: number }> {
  const { org } = await requireOrg(slug);
  const id = parseUuidOr404(contractId, "ID de contrato inválido");
  const exec = tx ?? db;
  const now = new Date();
  const updated = await exec
    .update(receivables)
    .set({ status: "cancelled", cancelledAt: now, updatedAt: now })
    .where(
      and(
        eq(receivables.contractId, id),
        eq(receivables.organizationId, org.id),
        eq(receivables.status, "pending"),
      ),
    )
    .returning({ id: receivables.id });
  return { ok: true, cancelled: updated.length };
}

/** Lista com nome do cliente e número do contrato, para a página. Mesmos filtros de listReceivables. */
export async function listReceivablesForPage(
  slug: string,
  options: ListReceivablesOptions = {},
): Promise<ReceivableListItem[]> {
  const { org } = await requireOrg(slug);
  return db
    .select({
      id: receivables.id,
      organizationId: receivables.organizationId,
      clientId: receivables.clientId,
      contractId: receivables.contractId,
      quoteId: receivables.quoteId,
      label: receivables.label,
      position: receivables.position,
      amountCents: receivables.amountCents,
      dueDate: receivables.dueDate,
      status: receivables.status,
      paymentMethod: receivables.paymentMethod,
      paidAt: receivables.paidAt,
      cancelledAt: receivables.cancelledAt,
      createdAt: receivables.createdAt,
      updatedAt: receivables.updatedAt,
      clientName: clients.name,
      contractNumber: contracts.number,
    })
    .from(receivables)
    .innerJoin(
      clients,
      and(eq(clients.id, receivables.clientId), eq(clients.organizationId, receivables.organizationId)),
    )
    .innerJoin(
      contracts,
      and(eq(contracts.id, receivables.contractId), eq(contracts.organizationId, receivables.organizationId)),
    )
    .where(and(...receivableFilters(org.id, options)))
    .orderBy(asc(receivables.dueDate), asc(receivables.position));
}

/** Clientes que já têm parcela nesta org (para o filtro). Não use listClients: ele é paginado. */
export async function listReceivableClientOptions(slug: string): Promise<ReceivableClientOption[]> {
  const { org } = await requireOrg(slug);
  return db
    .selectDistinct({ id: clients.id, name: clients.name })
    .from(receivables)
    .innerJoin(
      clients,
      and(eq(clients.id, receivables.clientId), eq(clients.organizationId, receivables.organizationId)),
    )
    .where(eq(receivables.organizationId, org.id))
    .orderBy(asc(clients.name));
}

/**
 * Totais da org inteira, sem aplicar os filtros da lista.
 * Pendente inclui as atrasadas. Recebido no mês usa paidAt no calendário da Bahia.
 */
export async function summarizeReceivables(
  slug: string,
  now: Date = new Date(),
): Promise<ReceivableTotals> {
  const rows = await listReceivables(slug);
  return summarizeReceivableRows(rows, now);
}

export type ReceivableAnalyticsPeriod = AnalyticsPeriod;

export type ReceivableAnalytics = {
  period: AnalyticsPeriod;
  monthKeys: string[];
  months: MonthlyBucket[];
  cumulative: { month: string; cumulativeCents: number }[];
  byClient: { clientId: string; clientName: string; receivedCents: number }[];
  byPaymentMethod: { paymentMethod: ReceivablePaymentMethod | null; receivedCents: number }[];
};

function parseAnalyticsPeriod(period: string | undefined): AnalyticsPeriod {
  return period === "6" || period === "12" || period === "year" ? period : "6";
}

/**
 * Agregados da org da sessão para a tela de análise.
 * Período inválido ou ausente cai em "6". A matemática vem do módulo puro.
 */
export async function loadReceivableAnalytics(
  slug: string,
  period?: string,
  now: Date = new Date(),
): Promise<ReceivableAnalytics> {
  const resolved = parseAnalyticsPeriod(period);
  const monthKeys = listMonthKeys(resolved, now);
  const rows = await listReceivablesForPage(slug);
  const months = buildMonthlyAnalytics(rows, monthKeys, now);
  const names = new Map(rows.map((row) => [row.clientId, row.clientName]));
  return {
    period: resolved,
    monthKeys,
    months,
    cumulative: cumulativeReceived(months),
    byClient: receivedByClient(rows, monthKeys).map((item) => ({
      ...item,
      clientName: names.get(item.clientId) ?? item.clientId,
    })),
    byPaymentMethod: receivedByPaymentMethod(rows, monthKeys),
  };
}
