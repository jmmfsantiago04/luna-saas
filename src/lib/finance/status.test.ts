import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  assertTransition,
  canCancel,
  canMarkPaid,
  canUndoPaid,
  isOverdue,
  ReceivableStatusError,
  currentMonthBoundsBahia,
  todayDateOnly,
  type ReceivableAction,
  type ReceivableStatus,
} from "./status";

describe("isOverdue", () => {
  it("is overdue only when pending and the due date is before today, compared as YYYY-MM-DD strings", () => {
    assert.equal(
      isOverdue({ status: "pending", dueDate: "2026-11-01", today: "2026-11-29" }),
      true,
    );
    assert.equal(
      isOverdue({ status: "pending", dueDate: "2026-11-29", today: "2026-11-29" }),
      false,
    );
    assert.equal(
      isOverdue({ status: "pending", dueDate: "2026-12-01", today: "2026-11-29" }),
      false,
    );
  });

  it("never treats paid or cancelled installments as overdue, even with a past due date", () => {
    assert.equal(isOverdue({ status: "paid", dueDate: "2026-01-01", today: "2026-11-29" }), false);
    assert.equal(
      isOverdue({ status: "cancelled", dueDate: "2026-01-01", today: "2026-11-29" }),
      false,
    );
  });

  it("compares date strings lexicographically without constructing a Date", () => {
    // "2026-09-30" < "2026-10-01" as text; a naive Date-only parse can shift a day in some zones.
    assert.equal(
      isOverdue({ status: "pending", dueDate: "2026-09-30", today: "2026-10-01" }),
      true,
    );
    assert.equal("2026-09-30" < "2026-10-01", true);
  });
});

describe("todayDateOnly", () => {
  it("formats the America/Bahia calendar date as YYYY-MM-DD for a fixed instant", () => {
    // 2026-11-29 02:00 UTC is still 2026-11-28 23:00 in America/Bahia (UTC-3).
    const still28thInBahia = new Date("2026-11-29T02:00:00.000Z");
    assert.equal(todayDateOnly(still28thInBahia), "2026-11-28");
    const already29thInBahia = new Date("2026-11-29T03:00:00.000Z");
    assert.equal(todayDateOnly(already29thInBahia), "2026-11-29");
  });
});

describe("currentMonthBoundsBahia", () => {
  it("usa o mês civil em America/Bahia, com fim exclusivo no mês seguinte", () => {
    // 30/11/2026 23:30-03:00 ainda é novembro na Bahia
    const { start, endExclusive } = currentMonthBoundsBahia(
      new Date("2026-11-30T23:30:00-03:00"),
    );
    assert.equal(start.toISOString(), new Date("2026-11-01T00:00:00-03:00").toISOString());
    assert.equal(endExclusive.toISOString(), new Date("2026-12-01T00:00:00-03:00").toISOString());
  });

  it("vira o ano quando o mês é dezembro", () => {
    const { start, endExclusive } = currentMonthBoundsBahia(
      new Date("2026-12-15T12:00:00-03:00"),
    );
    assert.equal(start.toISOString(), new Date("2026-12-01T00:00:00-03:00").toISOString());
    assert.equal(endExclusive.toISOString(), new Date("2027-01-01T00:00:00-03:00").toISOString());
  });
});

describe("status transitions", () => {
  it("allows pending→paid, paid→pending, and pending→cancelled", () => {
    assert.equal(canMarkPaid("pending"), true);
    assert.equal(canUndoPaid("paid"), true);
    assert.equal(canCancel("pending"), true);
    assert.doesNotThrow(() => assertTransition("pending", "markPaid"));
    assert.doesNotThrow(() => assertTransition("paid", "undoPaid"));
    assert.doesNotThrow(() => assertTransition("pending", "cancel"));
  });

  it("rejects every other transition", () => {
    const invalid: Array<[ReceivableStatus, ReceivableAction]> = [
      ["paid", "markPaid"],
      ["cancelled", "markPaid"],
      ["pending", "undoPaid"],
      ["cancelled", "undoPaid"],
      ["paid", "cancel"],
      ["cancelled", "cancel"],
    ];
    for (const [status, action] of invalid) {
      assert.equal(
        action === "markPaid" ? canMarkPaid(status) : action === "undoPaid" ? canUndoPaid(status) : canCancel(status),
        false,
        `${status} + ${action} should be rejected`,
      );
      assert.throws(() => assertTransition(status, action), ReceivableStatusError);
    }
  });
});
