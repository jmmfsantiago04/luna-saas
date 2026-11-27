import { z } from "zod";
import { parseBRL } from "@/lib/money";

export const SERVICE_NAME_MAX = 200;
export const SERVICE_DESCRIPTION_MAX = 2000;
export const SERVICE_DURATION_HOURS_MIN = 1;
export const SERVICE_DURATION_HOURS_MAX = 24;
export const SERVICE_DELIVERABLES_MAX = 20;
export const SERVICE_DELIVERABLE_MAX = 200;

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

/** Inteiro obrigatório (aceita string de formulário, ex.: "6"). */
function requiredInt(label: string, min: number, max: number) {
  return z.preprocess((value) => {
    if (value === undefined || value === null) return value;
    if (typeof value === "number") return value;
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    if (trimmed.length === 0) return trimmed;
    if (!/^-?\d+$/.test(trimmed)) return trimmed;
    return Number(trimmed);
  }, z
    .number({ error: `${label} é obrigatória` })
    .int(`${label} deve ser um número inteiro`)
    .min(min, `${label} deve ser no mínimo ${min}`)
    .max(max, `${label} deve ser no máximo ${max}`));
}

function requiredBRL(label: string) {
  return z.preprocess((value) => {
    if (value === undefined || value === null) return value;
    if (typeof value !== "string") return value;
    return value.trim();
  }, z
    .string({ error: `${label} é obrigatório` })
    .transform((value, ctx) => {
      if (value.length === 0) {
        ctx.addIssue({ code: "custom", message: `${label} é obrigatório` });
        return z.NEVER;
      }
      const cents = parseBRL(value);
      if (cents === null) {
        ctx.addIssue({ code: "custom", message: `${label} inválido` });
        return z.NEVER;
      }
      return cents;
    }));
}

function optionalBRL(label: string) {
  return z.preprocess((value) => {
    if (value === undefined || value === null) return null;
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  }, z.union([
    z.null(),
    z.string().transform((value, ctx) => {
      const cents = parseBRL(value);
      if (cents === null) {
        ctx.addIssue({ code: "custom", message: `${label} inválido` });
        return z.NEVER;
      }
      return cents;
    }),
  ]));
}

/** Checkbox HTML: "on" => true; ausente / vazio / off => false. */
const plusTravelField = z.preprocess((value) => {
  if (value === true || value === "on" || value === "true") return true;
  if (
    value === undefined ||
    value === null ||
    value === false ||
    value === "" ||
    value === "off" ||
    value === "false"
  ) {
    return false;
  }
  return value;
}, z.boolean({ error: "Deslocamento inválido" }));

/**
 * Textarea: uma entrega por linha. Linhas em branco são ignoradas.
 * Aceita também um array de strings já separado.
 */
const deliverablesField = z.preprocess((value) => {
  if (value === undefined || value === null || value === "") return [];
  if (typeof value === "string") {
    return value
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === "string" ? item.trim() : item))
      .filter((item) => item !== "");
  }
  return value;
}, z
  .array(
    z.string().max(
      SERVICE_DELIVERABLE_MAX,
      `Cada entrega deve ter no máximo ${SERVICE_DELIVERABLE_MAX} caracteres`,
    ),
  )
  .max(SERVICE_DELIVERABLES_MAX, `Máximo de ${SERVICE_DELIVERABLES_MAX} entregas`));

/**
 * Payload de campos do serviço (não inclui organizationId / timestamps / id).
 * `price` e `extraHourPrice` entram como texto BRL e saem em centavos.
 * `.strict()` rejeita chaves extras — organizationId nunca vem do caller.
 */
export const serviceFieldsSchema = z
  .object({
    name: z
      .string({ error: "Nome é obrigatório" })
      .trim()
      .min(1, "Nome é obrigatório")
      .max(SERVICE_NAME_MAX, `Nome deve ter no máximo ${SERVICE_NAME_MAX} caracteres`),
    description: optionalText(SERVICE_DESCRIPTION_MAX, "Descrição"),
    durationHours: requiredInt(
      "Duração",
      SERVICE_DURATION_HOURS_MIN,
      SERVICE_DURATION_HOURS_MAX,
    ),
    price: requiredBRL("Preço"),
    extraHourPrice: optionalBRL("Valor da hora extra"),
    plusTravel: plusTravelField,
    deliverables: deliverablesField,
  })
  .strict()
  .transform((data) => ({
    name: data.name,
    description: data.description,
    durationHours: data.durationHours,
    priceCents: data.price,
    extraHourPriceCents: data.extraHourPrice,
    plusTravel: data.plusTravel,
    deliverables: data.deliverables,
  }));

export type ServiceFieldsInput = z.input<typeof serviceFieldsSchema>;
export type ServiceFields = z.output<typeof serviceFieldsSchema>;

export function parseServiceFields(data: unknown) {
  return serviceFieldsSchema.safeParse(data);
}
