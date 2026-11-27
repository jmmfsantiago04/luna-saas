import { z } from "zod";
import { parseBahiaDateTime } from "@/lib/dates";

export { parseBahiaDateTime } from "@/lib/dates";

export const INTERACTION_TYPES = ["note", "call", "meeting", "whatsapp"] as const;
export type InteractionType = (typeof INTERACTION_TYPES)[number];

export const INTERACTION_CONTENT_MAX = 2000;

const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;

export const interactionFieldsSchema = z
  .object({
    type: z.enum(INTERACTION_TYPES, {
      error: "Tipo deve ser note, call, meeting ou whatsapp",
    }),
    content: z
      .string({ error: "Conteúdo é obrigatório" })
      .trim()
      .min(1, "Conteúdo é obrigatório")
      .max(
        INTERACTION_CONTENT_MAX,
        `Conteúdo deve ter no máximo ${INTERACTION_CONTENT_MAX} caracteres`,
      ),
    occurredAt: z
      .string({ error: "Data e hora são obrigatórias" })
      .transform((value, ctx) => {
        const date = parseBahiaDateTime(value);
        if (!date) {
          ctx.addIssue({ code: "custom", message: "Data e hora inválidas" });
          return z.NEVER;
        }
        if (date.getTime() > Date.now() + FUTURE_TOLERANCE_MS) {
          ctx.addIssue({
            code: "custom",
            message: "Data e hora não podem ser no futuro",
          });
          return z.NEVER;
        }
        return date;
      }),
  })
  .strict();

export type InteractionFieldsInput = z.input<typeof interactionFieldsSchema>;
export type InteractionFields = z.output<typeof interactionFieldsSchema>;

export function parseInteractionFields(data: unknown) {
  return interactionFieldsSchema.safeParse(data);
}
