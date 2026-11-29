import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildMonthlyAnalytics,
  cumulativeReceived,
  listMonthKeys,
  monthKeyFromDateOnly,
  monthKeyFromInstant,
  monthOverMonthChange,
  receivedByClient,
  receivedByPaymentMethod,
  type AnalyticsInputRow,
} from "./analytics";

const now = new Date("2026-11-29T15:00:00-03:00");

function row(overrides: Partial<AnalyticsInputRow> & Pick<AnalyticsInputRow, "status" | "amountCents">): AnalyticsInputRow {
  return {
    dueDate: "2026-11-10",
    paidAt: null,
    clientId: "client-a",
    paymentMethod: null,
    ...overrides,
  };
}

describe("month keys", () => {
  it("listMonthKeys('6') ends at the current Bahia month and has six months", () => {
    assert.deepEqual(listMonthKeys("6", now), [
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
    ]);
  });

  it("listMonthKeys('year') covers January through December of the current Bahia year", () => {
    const keys = listMonthKeys("year", now);
    assert.equal(keys[0], "2026-01");
    assert.equal(keys[11], "2026-12");
    assert.equal(keys.length, 12);
  });

  it("listMonthKeys('6') crosses the year boundary when the current month is January", () => {
    assert.deepEqual(listMonthKeys("6", new Date("2026-01-10T12:00:00-03:00")), [
      "2025-08",
      "2025-09",
      "2025-10",
      "2025-11",
      "2025-12",
      "2026-01",
    ]);
  });

  it("listMonthKeys('12') has twelve months ending at the current Bahia month", () => {
    const keys = listMonthKeys("12", now);
    assert.equal(keys[0], "2025-12");
    assert.equal(keys[11], "2026-11");
    assert.equal(keys.length, 12);
  });

  it("derives YYYY-MM from a date-only string and from a Bahia instant", () => {
    assert.equal(monthKeyFromDateOnly("2026-10-01"), "2026-10");
    assert.equal(monthKeyFromInstant(new Date("2026-11-30T23:30:00-03:00")), "2026-11");
    assert.equal(monthKeyFromInstant(new Date("2026-12-01T00:30:00-03:00")), "2026-12");
  });
});

describe("buildMonthlyAnalytics", () => {
  const months = listMonthKeys("6", now);

  it("counts a November payment as received in November even when the due date is in October", () => {
    const buckets = buildMonthlyAnalytics(
      [
        row({
          status: "paid",
          amountCents: 45_000,
          dueDate: "2026-10-01",
          paidAt: new Date("2026-11-15T10:00:00-03:00"),
        }),
      ],
      months,
      now,
    );
    const october = buckets.find((b) => b.month === "2026-10")!;
    const november = buckets.find((b) => b.month === "2026-11")!;
    assert.equal(october.expectedCents, 45_000);
    assert.equal(october.receivedCents, 0);
    assert.equal(november.receivedCents, 45_000);
    assert.equal(november.expectedCents, 0);
  });

  it("buckets paidAt by the America/Bahia calendar date, not UTC", () => {
    const buckets = buildMonthlyAnalytics(
      [
        row({
          status: "paid",
          amountCents: 10_000,
          dueDate: "2026-11-30",
          paidAt: new Date("2026-11-30T23:30:00-03:00"),
        }),
        row({
          status: "paid",
          amountCents: 20_000,
          dueDate: "2026-12-01",
          paidAt: new Date("2026-12-01T00:30:00-03:00"),
          clientId: "client-b",
        }),
      ],
      months,
      now,
    );
    const november = buckets.find((b) => b.month === "2026-11")!;
    assert.equal(november.receivedCents, 10_000);
    assert.equal(
      buckets.some((b) => b.month === "2026-12"),
      false,
    );
  });

  it("treats a pending overdue October installment as expected, pending and overdue in October", () => {
    const buckets = buildMonthlyAnalytics(
      [row({ status: "pending", amountCents: 80_000, dueDate: "2026-10-15" })],
      months,
      now,
    );
    const october = buckets.find((b) => b.month === "2026-10")!;
    assert.deepEqual(october, {
      month: "2026-10",
      receivedCents: 0,
      expectedCents: 80_000,
      pendingCents: 80_000,
      overdueCents: 80_000,
      cancelledCents: 0,
    });
    const november = buckets.find((b) => b.month === "2026-11")!;
    assert.equal(november.receivedCents, 0);
    assert.equal(november.expectedCents, 0);
  });

  it("counts a cancelled October installment only as cancelled, not as expected", () => {
    const buckets = buildMonthlyAnalytics(
      [row({ status: "cancelled", amountCents: 30_000, dueDate: "2026-10-20" })],
      months,
      now,
    );
    const october = buckets.find((b) => b.month === "2026-10")!;
    assert.equal(october.cancelledCents, 30_000);
    assert.equal(october.expectedCents, 0);
    assert.equal(october.pendingCents, 0);
    assert.equal(october.receivedCents, 0);
  });

  it("keeps months without rows as zeros so the series has no holes", () => {
    const buckets = buildMonthlyAnalytics([], months, now);
    assert.equal(buckets.length, 6);
    assert.deepEqual(
      buckets.map((b) => b.month),
      months,
    );
    assert.equal(
      buckets.every(
        (b) =>
          b.receivedCents === 0 &&
          b.expectedCents === 0 &&
          b.pendingCents === 0 &&
          b.overdueCents === 0 &&
          b.cancelledCents === 0,
      ),
      true,
    );
  });
});

describe("monthOverMonthChange and cumulativeReceived", () => {
  it("computes the fractional change and the 100% / empty edge cases", () => {
    assert.equal(monthOverMonthChange(150_000, 100_000), 0.5);
    assert.equal(monthOverMonthChange(10_000, 0), 1);
    assert.equal(monthOverMonthChange(0, 0), null);
  });

  it("accumulates only receivedCents across the month series", () => {
    const points = cumulativeReceived(
      buildMonthlyAnalytics(
        [
          row({
            status: "paid",
            amountCents: 10_000,
            dueDate: "2026-09-01",
            paidAt: new Date("2026-09-10T12:00:00-03:00"),
          }),
          row({
            status: "paid",
            amountCents: 25_000,
            dueDate: "2026-11-01",
            paidAt: new Date("2026-11-05T12:00:00-03:00"),
            clientId: "client-b",
          }),
          row({ status: "pending", amountCents: 99_000, dueDate: "2026-10-01" }),
        ],
        listMonthKeys("6", now),
        now,
      ),
    );
    assert.deepEqual(
      points.map((p) => p.cumulativeCents),
      [0, 0, 0, 10_000, 10_000, 35_000],
    );
    assert.deepEqual(
      points.map((p) => p.month),
      listMonthKeys("6", now),
    );
  });
});

describe("receivedByClient and receivedByPaymentMethod", () => {
  const months = listMonthKeys("6", now);

  const rows: AnalyticsInputRow[] = [
    row({
      status: "paid",
      amountCents: 40_000,
      dueDate: "2026-11-01",
      paidAt: new Date("2026-11-02T12:00:00-03:00"),
      clientId: "client-a",
      paymentMethod: "pix",
    }),
    row({
      status: "paid",
      amountCents: 15_000,
      dueDate: "2026-11-01",
      paidAt: new Date("2026-11-20T12:00:00-03:00"),
      clientId: "client-a",
      paymentMethod: null,
    }),
    row({
      status: "paid",
      amountCents: 20_000,
      dueDate: "2026-10-01",
      paidAt: new Date("2026-10-05T12:00:00-03:00"),
      clientId: "client-b",
      paymentMethod: "transfer",
    }),
    row({
      status: "paid",
      amountCents: 99_000,
      dueDate: "2026-05-01",
      paidAt: new Date("2026-05-10T12:00:00-03:00"),
      clientId: "client-c",
      paymentMethod: "cash",
    }),
    row({
      status: "pending",
      amountCents: 50_000,
      dueDate: "2026-11-01",
      clientId: "client-a",
      paymentMethod: "pix",
    }),
  ];

  it("sums received by client only for paidAt months inside the period, descending", () => {
    assert.deepEqual(receivedByClient(rows, months), [
      { clientId: "client-a", receivedCents: 55_000 },
      { clientId: "client-b", receivedCents: 20_000 },
    ]);
  });

  it("sums received by payment method only for paidAt months inside the period, with null as its own category", () => {
    assert.deepEqual(receivedByPaymentMethod(rows, months), [
      { paymentMethod: "pix", receivedCents: 40_000 },
      { paymentMethod: "transfer", receivedCents: 20_000 },
      { paymentMethod: null, receivedCents: 15_000 },
    ]);
  });
});
