import { z } from "zod";

/** App-level cap for per-org source and category names. */
export const LOOKUP_NAME_MAX = 80;

export const lookupNameSchema = z
  .string({ error: "Nome é obrigatório" })
  .trim()
  .min(1, "Nome é obrigatório")
  .max(LOOKUP_NAME_MAX, `Nome deve ter no máximo ${LOOKUP_NAME_MAX} caracteres`);

/**
 * Payload for creating a source or category (name only).
 * `.strict()` rejeita chaves extras — organizationId nunca vem do caller.
 */
export const lookupFieldsSchema = z
  .object({
    name: lookupNameSchema,
  })
  .strict();

export type LookupFieldsInput = z.input<typeof lookupFieldsSchema>;
export type LookupFields = z.output<typeof lookupFieldsSchema>;

export function parseLookupFields(data: unknown) {
  return lookupFieldsSchema.safeParse(data);
}
