import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { summarizeReceivableRows, type ReceivableTotalsRow } from "./totals";

const now = new Date("2026-11-29T15:00:00-03:00");

function row(overrides: Partial<ReceivableTotalsRow> & Pick<ReceivableTotalsRow, "status" | "amountCents">): ReceivableTotalsRow {
  return {
    dueDate: "2026-12-20",
    paidAt: null,
    ...overrides,
  };
}

describe("summarizeReceivableRows", () => {
  it("adds a pending overdue installment to both pending and overdue totals", () => {
    const totals = summarizeReceivableRows(
      [row({ status: "pending", amountCents: 45_000, dueDate: "2026-11-01" })],
      now,
    );
    assert.deepEqual(totals, {
      pendingCents: 45_000,
      overdueCents: 45_000,
      receivedThisMonthCents: 0,
    });
  });

  it("counts a pending future installment as pending but not overdue", () => {
    const totals = summarizeReceivableRows(
      [row({ status: "pending", amountCents: 105_000, dueDate: "2026-12-20" })],
      now,
    );
    assert.deepEqual(totals, {
      pendingCents: 105_000,
      overdueCents: 0,
      receivedThisMonthCents: 0,
    });
  });

  it("includes a payment made this month in receivedThisMonthCents", () => {
    const totals = summarizeReceivableRows(
      [
        row({
          status: "paid",
          amountCents: 45_000,
          dueDate: "2026-11-10",
          paidAt: new Date("2026-11-15T10:00:00-03:00"),
        }),
      ],
      now,
    );
    assert.deepEqual(totals, {
      pendingCents: 0,
      overdueCents: 0,
      receivedThisMonthCents: 45_000,
    });
  });

  it("does not include a payment from the previous month, and ignores cancelled rows", () => {
    const totals = summarizeReceivableRows(
      [
        row({
          status: "paid",
          amountCents: 80_000,
          dueDate: "2026-10-01",
          paidAt: new Date("2026-10-31T23:30:00-03:00"),
        }),
        row({
          status: "cancelled",
          amountCents: 99_000,
          dueDate: "2026-11-01",
        }),
      ],
      now,
    );
    assert.deepEqual(totals, {
      pendingCents: 0,
      overdueCents: 0,
      receivedThisMonthCents: 0,
    });
  });
});
