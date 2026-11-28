/** Pure integer-cent math for quote totals. No I/O, no hidden defaults. */

export type QuoteTotalItem = {
  unitPriceCents: number;
  extraHours: number;
  extraHourPriceCents: number | null;
  quantity: number;
};

export type CalculateQuoteTotalsInput = {
  items: QuoteTotalItem[];
  travelCents: number;
  applyCashDiscount: boolean;
  cashDiscountPercent: number | null;
  reservationPercent: number | null;
};

export type QuoteTotals = {
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  reservationCents: number | null;
};

/** Line total: (unitPrice + extraHours * extraHourPrice) * quantity. Null extra-hour price counts as 0. */
export function calculateQuoteItemLineTotal(item: QuoteTotalItem): number {
  const extraHourPrice = item.extraHourPriceCents ?? 0;
  return (item.unitPriceCents + item.extraHours * extraHourPrice) * item.quantity;
}

/**
 * Computes stored quote totals from line items, travel, and snapshotted commercial percents.
 * Discount applies only when applyCashDiscount is true and cashDiscountPercent is not null.
 * Reservation is null when reservationPercent is null; otherwise Math.round of the discounted total.
 */
export function calculateQuoteTotals(input: CalculateQuoteTotalsInput): QuoteTotals {
  const itemsCents = input.items.reduce((sum, item) => sum + calculateQuoteItemLineTotal(item), 0);
  const subtotalCents = itemsCents + input.travelCents;

  const discountCents =
    input.applyCashDiscount && input.cashDiscountPercent != null
      ? Math.round((subtotalCents * input.cashDiscountPercent) / 100)
      : 0;

  const totalCents = subtotalCents - discountCents;

  const reservationCents =
    input.reservationPercent != null
      ? Math.round((totalCents * input.reservationPercent) / 100)
      : null;

  return { subtotalCents, discountCents, totalCents, reservationCents };
}
