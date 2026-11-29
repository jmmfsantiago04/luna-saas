import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildInstallments, InstallmentPlanError, signingDueDates } from "./installments";

const dates = {
  reservationDueDate: "2026-11-29",
  balanceDueDate: "2026-12-20",
};

describe("buildInstallments", () => {
  it("splits a typical Luna case into Reserva + Saldo that sum to the total", () => {
    const plan = buildInstallments({
      totalCents: 150_000,
      reservationCents: 45_000,
      ...dates,
    });
    assert.deepEqual(plan, [
      { position: 1, label: "Reserva", amountCents: 45_000, dueDate: "2026-11-29" },
      { position: 2, label: "Saldo", amountCents: 105_000, dueDate: "2026-12-20" },
    ]);
    assert.equal(
      plan.reduce((sum, item) => sum + item.amountCents, 0),
      150_000,
    );
  });

  it("uses snapshotted cents from the MADELEINE totals case without rounding again", () => {
    const plan = buildInstallments({
      totalCents: 190_000,
      reservationCents: 57_000,
      ...dates,
    });
    assert.equal(plan.length, 2);
    assert.equal(plan[0]!.amountCents, 57_000);
    assert.equal(plan[1]!.amountCents, 133_000);
    assert.equal(plan[0]!.amountCents + plan[1]!.amountCents, 190_000);
  });

  it("creates a single Total installment when there is no reservation", () => {
    const expected = [
      { position: 1, label: "Total", amountCents: 200_000, dueDate: "2026-12-20" },
    ];
    assert.deepEqual(
      buildInstallments({ totalCents: 200_000, reservationCents: null, ...dates }),
      expected,
    );
    assert.deepEqual(
      buildInstallments({ totalCents: 200_000, reservationCents: 0, ...dates }),
      expected,
    );
  });

  it("creates a single Reserva installment when the reservation equals the total", () => {
    const plan = buildInstallments({
      totalCents: 80_000,
      reservationCents: 80_000,
      ...dates,
    });
    assert.deepEqual(plan, [
      { position: 1, label: "Reserva", amountCents: 80_000, dueDate: "2026-11-29" },
    ]);
    assert.equal(plan.some((item) => item.amountCents === 0), false);
  });

  it("rejects a reservation greater than the total, a non-positive total, or non-integer cents", () => {
    assert.throws(
      () => buildInstallments({ totalCents: 100_000, reservationCents: 100_001, ...dates }),
      InstallmentPlanError,
    );
    assert.throws(
      () => buildInstallments({ totalCents: 0, reservationCents: null, ...dates }),
      InstallmentPlanError,
    );
    assert.throws(
      () => buildInstallments({ totalCents: -10, reservationCents: null, ...dates }),
      InstallmentPlanError,
    );
    assert.throws(
      () => buildInstallments({ totalCents: 100.5, reservationCents: null, ...dates }),
      InstallmentPlanError,
    );
    assert.throws(
      () => buildInstallments({ totalCents: 100_000, reservationCents: -1, ...dates }),
      InstallmentPlanError,
    );
  });
});

describe("signingDueDates", () => {
  it("uses the signing day for the reservation and the event date for the balance", () => {
    assert.deepEqual(signingDueDates("2026-11-29", "2026-12-20"), {
      reservationDueDate: "2026-11-29",
      balanceDueDate: "2026-12-20",
    });
  });

  it("falls back to the signing day when the event date is missing", () => {
    assert.deepEqual(signingDueDates("2026-11-29", null), {
      reservationDueDate: "2026-11-29",
      balanceDueDate: "2026-11-29",
    });
  });
});
