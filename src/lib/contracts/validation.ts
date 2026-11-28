import { z } from "zod";
import { findUnknownPlaceholders } from "@/lib/contracts/placeholders";

export const CONTRACT_TEMPLATE_NAME_MAX = 120;
export const CONTRACT_TITLE_MAX = 200;
export const CONTRACT_NOTES_MAX = 2000;
export const CONTRACT_CLAUSE_TITLE_MAX = 200;
export const CONTRACT_CLAUSE_BODY_MAX = 5000;
export const CONTRACT_CLAUSES_MIN = 1;
export const CONTRACT_CLAUSES_MAX = 50;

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

const clauseBodySchema = z
  .string({ error: "Texto é obrigatório" })
  .trim()
  .min(1, "Texto é obrigatório")
  .max(CONTRACT_CLAUSE_BODY_MAX, `Texto deve ter no máximo ${CONTRACT_CLAUSE_BODY_MAX} caracteres`)
  .superRefine((body, ctx) => {
    for (const key of findUnknownPlaceholders(body)) {
      ctx.addIssue({
        code: "custom",
        message: `Placeholder desconhecido: {{${key}}}`,
      });
    }
  });

/**
 * Uma cláusula: título e texto obrigatórios. Placeholders desconhecidos no texto são rejeitados.
 * A ordem das cláusulas é a posição no array do formulário (o Passo 4 grava sortOrder).
 */
export const clauseSchema = z
  .object({
    title: z
      .string({ error: "Título é obrigatório" })
      .trim()
      .min(1, "Título é obrigatório")
      .max(CONTRACT_CLAUSE_TITLE_MAX, `Título deve ter no máximo ${CONTRACT_CLAUSE_TITLE_MAX} caracteres`),
    body: clauseBodySchema,
  })
  .strict();

const clausesField = z
  .array(clauseSchema, { error: "Cláusulas inválidas" })
  .min(CONTRACT_CLAUSES_MIN, "Inclua pelo menos uma cláusula")
  .max(CONTRACT_CLAUSES_MAX, `Máximo de ${CONTRACT_CLAUSES_MAX} cláusulas`);

/**
 * Campos do modelo de contrato (não inclui organizationId / id / timestamps).
 * `.strict()` rejeita chaves extras — organizationId nunca vem do caller.
 */
export const templateFieldsSchema = z
  .object({
    name: z
      .string({ error: "Nome é obrigatório" })
      .trim()
      .min(1, "Nome é obrigatório")
      .max(CONTRACT_TEMPLATE_NAME_MAX, `Nome deve ter no máximo ${CONTRACT_TEMPLATE_NAME_MAX} caracteres`),
    clauses: clausesField,
  })
  .strict();

/**
 * Campos editáveis de um contrato em rascunho (título, notas e cláusulas).
 * Totais, datas e organizationId não vêm do formulário — ficam no snapshot do Passo 4.
 */
export const contractDraftFieldsSchema = z
  .object({
    title: optionalText(CONTRACT_TITLE_MAX, "Título"),
    notes: optionalText(CONTRACT_NOTES_MAX, "Notas"),
    clauses: clausesField,
  })
  .strict();

export type TemplateFieldsInput = z.input<typeof templateFieldsSchema>;
export type TemplateFields = z.output<typeof templateFieldsSchema>;
export type ContractDraftFieldsInput = z.input<typeof contractDraftFieldsSchema>;
export type ContractDraftFields = z.output<typeof contractDraftFieldsSchema>;
export type ClauseFields = z.output<typeof clauseSchema>;

export function parseTemplateFields(data: unknown) {
  return templateFieldsSchema.safeParse(data);
}

export function parseContractDraftFields(data: unknown) {
  return contractDraftFieldsSchema.safeParse(data);
}
