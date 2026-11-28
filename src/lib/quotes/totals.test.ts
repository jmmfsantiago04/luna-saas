import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calculateQuoteItemLineTotal, calculateQuoteTotals } from "./totals";

const madeleine = {
  unitPriceCents: 150_000,
  extraHours: 1,
  extraHourPriceCents: 30_000,
  quantity: 1,
};

describe("calculateQuoteItemLineTotal", () => {
  it("adds extra hours and treats a null extra-hour price as 0", () => {
    assert.equal(calculateQuoteItemLineTotal(madeleine), 180_000);
    assert.equal(
      calculateQuoteItemLineTotal({ ...madeleine, extraHourPriceCents: null }),
      150_000,
    );
  });

  it("multiplies by quantity greater than 1", () => {
    assert.equal(calculateQuoteItemLineTotal({ ...madeleine, quantity: 2 }), 360_000);
  });
});

describe("calculateQuoteTotals", () => {
  it("computes the Luna MADELEINE case with travel, 5% cash discount and 30% reservation", () => {
    const totals = calculateQuoteTotals({
      items: [madeleine],
      travelCents: 20_000,
      applyCashDiscount: true,
      cashDiscountPercent: 5,
      reservationPercent: 30,
    });
    assert.deepEqual(totals, {
      subtotalCents: 200_000,
      discountCents: 10_000,
      totalCents: 190_000,
      reservationCents: 57_000,
    });
  });

  it("skips the cash discount when applyCashDiscount is false", () => {
    const totals = calculateQuoteTotals({
      items: [madeleine],
      travelCents: 20_000,
      applyCashDiscount: false,
      cashDiscountPercent: 5,
      reservationPercent: 30,
    });
    assert.deepEqual(totals, {
      subtotalCents: 200_000,
      discountCents: 0,
      totalCents: 200_000,
      reservationCents: 60_000,
    });
  });

  it("treats null percents as no discount and no reservation", () => {
    const totals = calculateQuoteTotals({
      items: [madeleine],
      travelCents: 20_000,
      applyCashDiscount: true,
      cashDiscountPercent: null,
      reservationPercent: null,
    });
    assert.deepEqual(totals, {
      subtotalCents: 200_000,
      discountCents: 0,
      totalCents: 200_000,
      reservationCents: null,
    });
  });

  it("scales a line by quantity greater than 1", () => {
    const totals = calculateQuoteTotals({
      items: [{ unitPriceCents: 150_000, extraHours: 0, extraHourPriceCents: 30_000, quantity: 2 }],
      travelCents: 0,
      applyCashDiscount: false,
      cashDiscountPercent: 5,
      reservationPercent: null,
    });
    assert.deepEqual(totals, {
      subtotalCents: 300_000,
      discountCents: 0,
      totalCents: 300_000,
      reservationCents: null,
    });
  });

  it("rounds half-up with Math.round for discount and reservation", () => {
    const totals = calculateQuoteTotals({
      items: [{ unitPriceCents: 3_333, extraHours: 0, extraHourPriceCents: null, quantity: 1 }],
      travelCents: 0,
      applyCashDiscount: true,
      cashDiscountPercent: 5,
      reservationPercent: 30,
    });
    // 5% of 3333 = 166.65 → 167; total 3166; 30% of 3166 = 949.8 → 950
    assert.deepEqual(totals, {
      subtotalCents: 3_333,
      discountCents: 167,
      totalCents: 3_166,
      reservationCents: 950,
    });
  });
});
