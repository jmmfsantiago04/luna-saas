/**
 * Agregação pura de parcelas por mês civil em America/Bahia. Sem I/O.
 *
 * - Recebido no mês M: parcela paga cujo paidAt, no calendário da Bahia, cai em M.
 *   (Pago atrasado em fevereiro conta em fevereiro, não no mês do vencimento.)
 * - Previsto no mês M: soma das parcelas não canceladas cujo dueDate (YYYY-MM-DD) cai em M.
 * - Pendente no mês M: status pending e vencimento em M (inclui atrasadas).
 * - Em atraso no mês M: pending, vencimento em M, e dueDate < hoje (comparação de strings).
 * - Cancelado no mês M: status cancelled com vencimento em M (não usa cancelledAt).
 * - Chave do mês: YYYY-MM. Valores em centavos inteiros.
 */

import { todayDateOnly, type ReceivableStatus } from "@/lib/finance/status";
import type { ReceivablePaymentMethod } from "@/lib/finance/validation";

export type AnalyticsPeriod = "6" | "12" | "year";

export type MonthlyBucket = {
  month: string;
  receivedCents: number;
  expectedCents: number;
  pendingCents: number;
  overdueCents: number;
  cancelledCents: number;
};

export type AnalyticsInputRow = {
  status: ReceivableStatus;
  amountCents: number;
  dueDate: string;
  paidAt: Date | null;
  clientId: string;
  paymentMethod: ReceivablePaymentMethod | null;
};

export type CumulativeReceivedPoint = {
  month: string;
  cumulativeCents: number;
};

export type ClientReceivedTotal = {
  clientId: string;
  receivedCents: number;
};

export type PaymentMethodReceivedTotal = {
  paymentMethod: ReceivablePaymentMethod | null;
  receivedCents: number;
};

export function monthKeyFromDateOnly(dateOnly: string): string {
  return dateOnly.slice(0, 7);
}

export function monthKeyFromInstant(at: Date): string {
  return todayDateOnly(at).slice(0, 7);
}

function padMonth(month: number): string {
  return String(month).padStart(2, "0");
}

function shiftMonth(yearMonth: string, delta: number): string {
  const year = Number(yearMonth.slice(0, 4));
  const month = Number(yearMonth.slice(5, 7));
  const index = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(index / 12);
  const nextMonth = (index % 12) + 1;
  return `${nextYear}-${padMonth(nextMonth)}`;
}

function emptyBucket(month: string): MonthlyBucket {
  return {
    month,
    receivedCents: 0,
    expectedCents: 0,
    pendingCents: 0,
    overdueCents: 0,
    cancelledCents: 0,
  };
}

export function listMonthKeys(period: AnalyticsPeriod, now: Date = new Date()): string[] {
  const current = monthKeyFromInstant(now);
  if (period === "year") {
    const year = current.slice(0, 4);
    return Array.from({ length: 12 }, (_, i) => `${year}-${padMonth(i + 1)}`);
  }
  const count = period === "6" ? 6 : 12;
  const keys: string[] = [];
  for (let offset = count - 1; offset >= 0; offset--) {
    keys.push(shiftMonth(current, -offset));
  }
  return keys;
}

export function buildMonthlyAnalytics(
  rows: AnalyticsInputRow[],
  monthKeys: string[],
  now: Date = new Date(),
): MonthlyBucket[] {
  const today = todayDateOnly(now);
  const buckets = new Map(monthKeys.map((month) => [month, emptyBucket(month)]));

  for (const row of rows) {
    const dueMonth = monthKeyFromDateOnly(row.dueDate);
    const dueBucket = buckets.get(dueMonth);

    if (row.status === "cancelled") {
      if (dueBucket) dueBucket.cancelledCents += row.amountCents;
      continue;
    }

    if (dueBucket) {
      dueBucket.expectedCents += row.amountCents;
      if (row.status === "pending") {
        dueBucket.pendingCents += row.amountCents;
        if (row.dueDate < today) dueBucket.overdueCents += row.amountCents;
      }
    }

    if (row.status === "paid" && row.paidAt) {
      const paidBucket = buckets.get(monthKeyFromInstant(row.paidAt));
      if (paidBucket) paidBucket.receivedCents += row.amountCents;
    }
  }

  return monthKeys.map((month) => buckets.get(month)!);
}

/** (atual - anterior) / anterior. Se anterior === 0: null quando atual === 0, senão +1 (100%). */
export function monthOverMonthChange(currentCents: number, previousCents: number): number | null {
  if (previousCents === 0) return currentCents === 0 ? null : 1;
  return (currentCents - previousCents) / previousCents;
}

export function cumulativeReceived(buckets: MonthlyBucket[]): CumulativeReceivedPoint[] {
  let sum = 0;
  return buckets.map((bucket) => {
    sum += bucket.receivedCents;
    return { month: bucket.month, cumulativeCents: sum };
  });
}

function receivedInPeriod(rows: AnalyticsInputRow[], monthKeys: string[]): AnalyticsInputRow[] {
  const allowed = new Set(monthKeys);
  return rows.filter(
    (row) =>
      row.status === "paid" &&
      row.paidAt !== null &&
      allowed.has(monthKeyFromInstant(row.paidAt)),
  );
}

export function receivedByClient(rows: AnalyticsInputRow[], monthKeys: string[]): ClientReceivedTotal[] {
  const totals = new Map<string, number>();
  for (const row of receivedInPeriod(rows, monthKeys)) {
    totals.set(row.clientId, (totals.get(row.clientId) ?? 0) + row.amountCents);
  }
  return [...totals.entries()]
    .map(([clientId, receivedCents]) => ({ clientId, receivedCents }))
    .sort((a, b) => b.receivedCents - a.receivedCents || a.clientId.localeCompare(b.clientId));
}

const METHOD_ORDER: Array<ReceivablePaymentMethod | null> = ["pix", "transfer", "cash", "other", null];

export function receivedByPaymentMethod(
  rows: AnalyticsInputRow[],
  monthKeys: string[],
): PaymentMethodReceivedTotal[] {
  const totals = new Map<ReceivablePaymentMethod | "none", number>();
  for (const row of receivedInPeriod(rows, monthKeys)) {
    const key = row.paymentMethod ?? "none";
    totals.set(key, (totals.get(key) ?? 0) + row.amountCents);
  }
  return [...totals.entries()]
    .map(([key, receivedCents]) => ({
      paymentMethod: key === "none" ? null : key,
      receivedCents,
    }))
    .sort((a, b) => {
      if (b.receivedCents !== a.receivedCents) return b.receivedCents - a.receivedCents;
      return METHOD_ORDER.indexOf(a.paymentMethod) - METHOD_ORDER.indexOf(b.paymentMethod);
    });
}
