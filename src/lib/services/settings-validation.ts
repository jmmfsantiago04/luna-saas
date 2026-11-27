import { z } from "zod";

export const SETTINGS_PERCENT_MIN = 0;
export const SETTINGS_PERCENT_MAX = 100;
export const SETTINGS_DAYS_MIN = 0;
export const SETTINGS_NOTES_MAX = 2000;

/**
 * Optional text: missing / null / whitespace-only => null.
 * Non-strings are rejected (no coercion from numbers/objects).
 */
function optionalText(max: number, label: string) {
  return z.preprocess((value) => {
    if (value === undefined || value === null) return null;
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  }, z.union([
    z.null(),
    z
      .string()
      .min(1, `${label} inválido`)
      .max(max, `${label} deve ter no máximo ${max} caracteres`),
  ]));
}

/**
 * Inteiro opcional (aceita string de formulário). Vazio => null.
 * Sem teto quando max é omitido, além do mínimo.
 */
function optionalInt(label: string, min: number, max?: number) {
  const numberSchema = z
    .number({ error: `${label} inválido` })
    .int(`${label} deve ser um número inteiro`)
    .min(min, `${label} deve ser no mínimo ${min}`);
  const bounded = max === undefined
    ? numberSchema
    : numberSchema.max(max, `${label} deve ser no máximo ${max}`);

  return z.preprocess((value) => {
    if (value === undefined || value === null) return null;
    if (typeof value === "number") return value;
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    if (trimmed.length === 0) return null;
    if (!/^-?\d+$/.test(trimmed)) return trimmed;
    return Number(trimmed);
  }, z.union([z.null(), bounded]));
}

/**
 * Condições comerciais da organização. Todos os campos são opcionais; vazio => null.
 * Sem valores padrão ocultos. `.strict()` rejeita organizationId e chaves extras.
 */
export const commercialSettingsFieldsSchema = z
  .object({
    reservationPercent: optionalInt("Percentual de reserva", SETTINGS_PERCENT_MIN, SETTINGS_PERCENT_MAX),
    cashDiscountPercent: optionalInt("Desconto à vista", SETTINGS_PERCENT_MIN, SETTINGS_PERCENT_MAX),
    storiesDeliveryDays: optionalInt("Prazo dos stories", SETTINGS_DAYS_MIN),
    galleryDeliveryDays: optionalInt("Prazo da galeria", SETTINGS_DAYS_MIN),
    alignmentDaysBefore: optionalInt("Dias de alinhamento", SETTINGS_DAYS_MIN),
    notes: optionalText(SETTINGS_NOTES_MAX, "Observações"),
  })
  .strict();

export type CommercialSettingsFieldsInput = z.input<typeof commercialSettingsFieldsSchema>;
export type CommercialSettingsFields = z.output<typeof commercialSettingsFieldsSchema>;

export function parseCommercialSettingsFields(data: unknown) {
  return commercialSettingsFieldsSchema.safeParse(data);
}
