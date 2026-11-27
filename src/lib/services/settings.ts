import "server-only";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { organizationCommercialSettings } from "@/db/schema";
import { requireOrg } from "@/lib/auth/org";
import { parseCommercialSettingsFields } from "@/lib/services/settings-validation";

export type CommercialSettingsRow = typeof organizationCommercialSettings.$inferSelect;

export type SettingsFieldErrors = Record<string, string[]>;

export type SettingsMutationResult =
  | { ok: true }
  | { ok: false; error: string; fieldErrors?: SettingsFieldErrors };

function fieldErrorsFromZod(error: z.ZodError): SettingsFieldErrors {
  const flat = error.flatten().fieldErrors as Record<string, string[] | undefined>;
  const out: SettingsFieldErrors = {};
  for (const [key, messages] of Object.entries(flat)) {
    if (Array.isArray(messages) && messages.length > 0) out[key] = messages;
  }
  return out;
}

export async function getCommercialSettings(
  slug: string,
): Promise<CommercialSettingsRow | null> {
  const { org } = await requireOrg(slug);
  const [row] = await db
    .select()
    .from(organizationCommercialSettings)
    .where(eq(organizationCommercialSettings.organizationId, org.id))
    .limit(1);
  return row ?? null;
}

export async function upsertCommercialSettings(
  slug: string,
  data: unknown,
): Promise<SettingsMutationResult> {
  const { org } = await requireOrg(slug);
  const parsed = parseCommercialSettingsFields(data);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Dados inválidos",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const fields = parsed.data;
  const now = new Date();

  await db
    .insert(organizationCommercialSettings)
    .values({
      organizationId: org.id,
      ...fields,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: organizationCommercialSettings.organizationId,
      set: {
        ...fields,
        updatedAt: now,
      },
    });

  return { ok: true };
}
