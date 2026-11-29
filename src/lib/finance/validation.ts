import { z } from "zod";

export const RECEIVABLE_PAYMENT_METHODS = ["pix", "transfer", "cash", "other"] as const;
export type ReceivablePaymentMethod = (typeof RECEIVABLE_PAYMENT_METHODS)[number];

/** Required YYYY-MM-DD (input type="date"); whitespace-only is treated as missing. */
const requiredIsoDate = z.preprocess((value) => {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}, z.iso.date("Data inválida"));

const optionalPaymentMethod = z.preprocess((value) => {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "string" && value.trim().length === 0) return undefined;
  return value;
}, z.enum(RECEIVABLE_PAYMENT_METHODS, { error: "Meio de pagamento inválido" }).optional());

/**
 * Edit the due date of a receivable. The id is a function argument, not in this payload.
 * organizationId is never accepted — it comes from the session.
 */
export const updateReceivableDueDateSchema = z
  .object({
    dueDate: requiredIsoDate,
  })
  .strict();

/** Mark a pending receivable as paid. paymentMethod is optional. */
export const markReceivablePaidSchema = z
  .object({
    paymentMethod: optionalPaymentMethod,
  })
  .strict();

/** Cancel a pending receivable. No extra fields. */
export const cancelReceivableSchema = z.object({}).strict();

export type UpdateReceivableDueDateInput = z.input<typeof updateReceivableDueDateSchema>;
export type UpdateReceivableDueDateFields = z.output<typeof updateReceivableDueDateSchema>;
export type MarkReceivablePaidInput = z.input<typeof markReceivablePaidSchema>;
export type MarkReceivablePaidFields = z.output<typeof markReceivablePaidSchema>;
export type CancelReceivableInput = z.input<typeof cancelReceivableSchema>;
export type CancelReceivableFields = z.output<typeof cancelReceivableSchema>;

export function parseUpdateReceivableDueDate(data: unknown) {
  return updateReceivableDueDateSchema.safeParse(data);
}

export function parseMarkReceivablePaid(data: unknown) {
  return markReceivablePaidSchema.safeParse(data);
}

export function parseCancelReceivable(data: unknown) {
  return cancelReceivableSchema.safeParse(data);
}
