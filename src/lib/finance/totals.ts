/** Pure totals from receivable rows. No I/O. */

import { currentMonthBoundsBahia, todayDateOnly, type ReceivableStatus } from "@/lib/finance/status";

export type ReceivableTotals = {
  pendingCents: number;
  overdueCents: number;
  receivedThisMonthCents: number;
};

export type ReceivableTotalsRow = {
  status: ReceivableStatus;
  amountCents: number;
  dueDate: string;
  paidAt: Date | null;
};

/**
 * Pendente includes overdue pending rows. Overdue is the pending subset with dueDate < today (YYYY-MM-DD).
 * Received this month uses paidAt in the America/Bahia civil month. Cancelled rows are ignored.
 */
export function summarizeReceivableRows(
  rows: ReceivableTotalsRow[],
  now: Date = new Date(),
): ReceivableTotals {
  const today = todayDateOnly(now);
  const { start, endExclusive } = currentMonthBoundsBahia(now);
  let pendingCents = 0;
  let overdueCents = 0;
  let receivedThisMonthCents = 0;
  for (const row of rows) {
    if (row.status === "pending") {
      pendingCents += row.amountCents;
      if (row.dueDate < today) overdueCents += row.amountCents;
    } else if (
      row.status === "paid" &&
      row.paidAt &&
      row.paidAt >= start &&
      row.paidAt < endExclusive
    ) {
      receivedThisMonthCents += row.amountCents;
    }
  }
  return { pendingCents, overdueCents, receivedThisMonthCents };
}
