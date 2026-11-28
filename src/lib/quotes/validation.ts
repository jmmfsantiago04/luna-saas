import { z } from "zod";
import { parseBRL } from "@/lib/money";

export const QUOTE_TITLE_MAX = 200;
export const QUOTE_NOTES_MAX = 2000;
export const QUOTE_ITEM_NAME_MAX = 200;
export const QUOTE_ITEM_DESCRIPTION_MAX = 2000;
export const QUOTE_ITEM_DELIVERABLES_MAX = 20;
export const QUOTE_ITEM_DELIVERABLE_MAX = 200;
export const QUOTE_ITEM_DURATION_HOURS_MIN = 1;
export const QUOTE_ITEM_DURATION_HOURS_MAX = 24;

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

/** UUID obrigatório (aceita string de formulário). */
function requiredUuid(label: string) {
  return z.preprocess((value) => {
    if (value === undefined || value === null) return value;
    if (typeof value !== "string") return value;
    return value.trim();
  }, z
    .string({ error: `${label} é obrigatório` })
    .min(1, `${label} é obrigatório`)
    .pipe(z.uuid(`${label} inválido`)));
}

/** UUID opcional: missing / null / whitespace-only => null. */
function optionalUuid(label: string) {
  return z.preprocess((value) => {
    if (value === undefined || value === null) return null;
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  }, z.union([
    z.null(),
    z.uuid(`${label} inválido`),
  ]));
}

/** Inteiro (aceita string de formulário, ex.: "2"). */
function formInt(
  label: string,
  min: number,
  options: { max?: number; required?: boolean; defaultValue?: number } = {},
) {
  const { max, required = true, defaultValue } = options;
  return z.preprocess((value) => {
    if (value === undefined || value === null || value === "") {
      return defaultValue !== undefined ? defaultValue : value;
    }
    if (typeof value === "number") return value;
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      return defaultValue !== undefined ? defaultValue : trimmed;
    }
    if (!/^-?\d+$/.test(trimmed)) return trimmed;
    return Number(trimmed);
  }, (() => {
    let schema = z
      .number({ error: required ? `${label} é obrigatório` : `${label} inválido` })
      .int(`${label} deve ser um número inteiro`)
      .min(min, `${label} deve ser no mínimo ${min}`);
    if (max !== undefined) {
      schema = schema.max(max, `${label} deve ser no máximo ${max}`);
    }
    return schema;
  })());
}

/** Inteiro opcional: vazio => null. */
function optionalInt(label: string, min: number, max: number) {
  return z.preprocess((value) => {
    if (value === undefined || value === null) return null;
    if (typeof value === "number") return value;
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : (/^-?\d+$/.test(trimmed) ? Number(trimmed) : trimmed);
  }, z.union([
    z.null(),
    z
      .number({ error: `${label} inválida` })
      .int(`${label} deve ser um número inteiro`)
      .min(min, `${label} deve ser no mínimo ${min}`)
      .max(max, `${label} deve ser no máximo ${max}`),
  ]));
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
function checkboxField(invalidMessage: string) {
  return z.preprocess((value) => {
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
  }, z.boolean({ error: invalidMessage }));
}

/** Data opcional no formato YYYY-MM-DD (input type="date"); vazio => null. */
const optionalIsoDate = z.preprocess((value) => {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}, z.union([z.null(), z.iso.date("Data inválida")]));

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
      QUOTE_ITEM_DELIVERABLE_MAX,
      `Cada entrega deve ter no máximo ${QUOTE_ITEM_DELIVERABLE_MAX} caracteres`,
    ),
  )
  .max(QUOTE_ITEM_DELIVERABLES_MAX, `Máximo de ${QUOTE_ITEM_DELIVERABLES_MAX} entregas`));

/**
 * Item do orçamento. serviceId é opcional (item avulso).
 * `unitPrice` e `extraHourPrice` entram como texto BRL e saem em centavos.
 */
export const quoteItemFieldsSchema = z
  .object({
    serviceId: optionalUuid("Serviço"),
    name: z
      .string({ error: "Nome é obrigatório" })
      .trim()
      .min(1, "Nome é obrigatório")
      .max(QUOTE_ITEM_NAME_MAX, `Nome deve ter no máximo ${QUOTE_ITEM_NAME_MAX} caracteres`),
    description: optionalText(QUOTE_ITEM_DESCRIPTION_MAX, "Descrição"),
    durationHours: optionalInt(
      "Duração",
      QUOTE_ITEM_DURATION_HOURS_MIN,
      QUOTE_ITEM_DURATION_HOURS_MAX,
    ),
    quantity: formInt("Quantidade", 1),
    unitPrice: requiredBRL("Preço"),
    extraHours: formInt("Horas extras", 0, { required: false, defaultValue: 0 }),
    extraHourPrice: optionalBRL("Valor da hora extra"),
    plusTravel: checkboxField("Deslocamento inválido"),
    deliverables: deliverablesField,
  })
  .strict()
  .transform((data) => ({
    serviceId: data.serviceId,
    name: data.name,
    description: data.description,
    durationHours: data.durationHours,
    quantity: data.quantity,
    unitPriceCents: data.unitPrice,
    extraHours: data.extraHours,
    extraHourPriceCents: data.extraHourPrice,
    plusTravel: data.plusTravel,
    deliverables: data.deliverables,
  }));

/**
 * Payload de campos do orçamento (não inclui organizationId / timestamps / id / totais).
 * Percentuais comerciais não vêm do formulário — o Passo 4 faz o snapshot das condições da org.
 * `.strict()` rejeita chaves extras — organizationId nunca vem do caller.
 */
export const quoteFieldsSchema = z
  .object({
    clientId: requiredUuid("Cliente"),
    title: optionalText(QUOTE_TITLE_MAX, "Título"),
    eventDate: optionalIsoDate,
    validUntil: optionalIsoDate,
    notes: optionalText(QUOTE_NOTES_MAX, "Notas"),
    travel: optionalBRL("Deslocamento"),
    applyCashDiscount: checkboxField("Desconto à vista inválido"),
    items: z
      .array(quoteItemFieldsSchema, { error: "Itens inválidos" })
      .min(1, "Inclua pelo menos um item"),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.eventDate && data.validUntil && data.validUntil > data.eventDate) {
      ctx.addIssue({
        code: "custom",
        message: "A validade não pode ser depois da data do evento",
        path: ["validUntil"],
      });
    }
  })
  .transform((data) => ({
    clientId: data.clientId,
    title: data.title,
    eventDate: data.eventDate,
    validUntil: data.validUntil,
    notes: data.notes,
    travelCents: data.travel,
    applyCashDiscount: data.applyCashDiscount,
    items: data.items,
  }));

export type QuoteFieldsInput = z.input<typeof quoteFieldsSchema>;
export type QuoteFields = z.output<typeof quoteFieldsSchema>;
export type QuoteItemFields = z.output<typeof quoteItemFieldsSchema>;

export function parseQuoteFields(data: unknown) {
  return quoteFieldsSchema.safeParse(data);
}
