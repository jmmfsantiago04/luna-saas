"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOrg } from "@/lib/auth/org";
import {
  archiveClient,
  createClient,
  restoreClient,
  updateClient,
  type ClientFieldErrors,
} from "@/lib/clients";
import {
  archiveClientCategory,
  archiveClientSource,
  createClientCategory,
  createClientSource,
  type LookupFieldErrors,
} from "@/lib/clients/lookups";
import { parseInteractionFields } from "@/lib/clients/interaction-validation";
import { createClientInteraction } from "@/lib/clients/interactions";

const BASIC_KEYS = ["name", "type", "email", "phone", "contact", "sourceId", "categoryId", "notes"] as const;
const EXTRA_KEYS = [
  "document",
  "birthDate",
  "addressStreet",
  "addressCity",
  "addressState",
  "addressZip",
  "instagram",
  "website",
  "tags",
] as const;

export type ClientFormKey = (typeof BASIC_KEYS)[number] | (typeof EXTRA_KEYS)[number];
export type ClientFormValues = Partial<Record<ClientFormKey, string>>;

export type ClientFormState = {
  error?: string;
  fieldErrors?: ClientFieldErrors;
  values?: ClientFormValues;
};

/** Só lê as chaves conhecidas: o organizationId nunca vem do formulário. */
function readValues(formData: FormData, keys: readonly ClientFormKey[]): ClientFormValues {
  const values: ClientFormValues = {};
  for (const key of keys) {
    const value = formData.get(key);
    values[key] = typeof value === "string" ? value : "";
  }
  return values;
}

export async function createClientAction(
  slug: string,
  _prev: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const values = readValues(formData, BASIC_KEYS);
  const result = await createClient(slug, values);
  if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors, values };

  revalidatePath(`/app/${slug}/clients`);
  redirect(`/app/${slug}/clients`);
}

export async function updateClientAction(
  slug: string,
  clientId: string,
  _prev: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  // A edição sempre envia todos os campos, para não apagar os extras sem querer.
  const values = readValues(formData, [...BASIC_KEYS, ...EXTRA_KEYS]);
  const result = await updateClient(slug, clientId, values);
  if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors, values };

  revalidatePath(`/app/${slug}/clients`);
  revalidatePath(`/app/${slug}/clients/${clientId}`);
  redirect(`/app/${slug}/clients/${clientId}`);
}

export async function archiveClientAction(slug: string, clientId: string) {
  await archiveClient(slug, clientId);
  revalidatePath(`/app/${slug}/clients`);
  revalidatePath(`/app/${slug}/clients/${clientId}`);
}

export async function restoreClientAction(slug: string, clientId: string) {
  await restoreClient(slug, clientId);
  revalidatePath(`/app/${slug}/clients`);
  revalidatePath(`/app/${slug}/clients/${clientId}`);
}

export type LookupFormValues = {
  name: string;
};

export type LookupFormState = {
  error?: string;
  fieldErrors?: LookupFieldErrors;
  values?: LookupFormValues;
  ok?: boolean;
};

/** Só lê o nome: organizationId vem da sessão, nunca do FormData. */
function lookupNameFromForm(formData: FormData) {
  const value = formData.get("name");
  return typeof value === "string" ? value : "";
}

function revalidateLookupPaths(slug: string) {
  revalidatePath(`/app/${slug}/clients`);
  revalidatePath(`/app/${slug}/clients/options`);
}

export async function createClientSourceAction(
  slug: string,
  _prev: LookupFormState,
  formData: FormData,
): Promise<LookupFormState> {
  const values = { name: lookupNameFromForm(formData) };
  const result = await createClientSource(slug, values);
  if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors, values };

  revalidateLookupPaths(slug);
  return { ok: true };
}

export async function archiveClientSourceAction(slug: string, id: string) {
  await archiveClientSource(slug, id);
  revalidateLookupPaths(slug);
}

export async function createClientCategoryAction(
  slug: string,
  _prev: LookupFormState,
  formData: FormData,
): Promise<LookupFormState> {
  const values = { name: lookupNameFromForm(formData) };
  const result = await createClientCategory(slug, values);
  if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors, values };

  revalidateLookupPaths(slug);
  return { ok: true };
}

export async function archiveClientCategoryAction(slug: string, id: string) {
  await archiveClientCategory(slug, id);
  revalidateLookupPaths(slug);
}

export type InteractionFormValues = {
  type: string;
  content: string;
  occurredAt: string;
};

export type InteractionFormState = {
  error?: string;
  fieldErrors?: ClientFieldErrors;
  values?: InteractionFormValues;
  ok?: boolean;
};

function fieldErrorsFromZod(error: z.ZodError): ClientFieldErrors {
  const flat = error.flatten().fieldErrors as Record<string, string[] | undefined>;
  const out: ClientFieldErrors = {};
  for (const [key, messages] of Object.entries(flat)) {
    if (Array.isArray(messages) && messages.length > 0) out[key] = messages;
  }
  return out;
}

function interactionText(formData: FormData, key: keyof InteractionFormValues) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function createClientInteractionAction(
  slug: string,
  clientId: string,
  _prev: InteractionFormState,
  formData: FormData,
): Promise<InteractionFormState> {
  const { org, user } = await requireOrg(slug);

  // Só os campos conhecidos: organizationId e createdBy vêm da sessão, nunca do formulário.
  const values: InteractionFormValues = {
    type: interactionText(formData, "type"),
    content: interactionText(formData, "content"),
    occurredAt: interactionText(formData, "occurredAt"),
  };

  const parsed = parseInteractionFields(values);
  if (!parsed.success) {
    return {
      error: "Dados inválidos",
      fieldErrors: fieldErrorsFromZod(parsed.error),
      values,
    };
  }

  const result = await createClientInteraction(org.id, user.id, clientId, parsed.data);
  if (!result.ok) {
    return { error: result.error, values };
  }

  revalidatePath(`/app/${slug}/clients/${clientId}`);
  return { ok: true };
}
