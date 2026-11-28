"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  acceptQuote,
  archiveQuote,
  createQuote,
  expireQuote,
  getQuote,
  rejectQuote,
  restoreQuote,
  sendQuote,
  updateQuote,
  type QuoteFieldErrors,
} from "@/lib/quotes";

const QUOTE_KEYS = [
  "clientId",
  "title",
  "eventDate",
  "validUntil",
  "notes",
  "travel",
  "applyCashDiscount",
] as const;

const ITEM_KEYS = [
  "serviceId",
  "name",
  "description",
  "durationHours",
  "quantity",
  "unitPrice",
  "extraHours",
  "extraHourPrice",
  "plusTravel",
  "deliverables",
] as const;

export type QuoteFormKey = (typeof QUOTE_KEYS)[number];
export type QuoteItemFormKey = (typeof ITEM_KEYS)[number];
export type QuoteItemFormValues = Partial<Record<QuoteItemFormKey, string>>;
export type QuoteFormValues = Partial<Record<QuoteFormKey, string>> & {
  items: QuoteItemFormValues[];
};

export type QuoteFormState = {
  error?: string;
  fieldErrors?: QuoteFieldErrors;
  values?: QuoteFormValues;
};

export type QuoteStatusActionState = {
  error?: string;
};

/** Cabeçalho: só chaves conhecidas. organizationId nunca vem do formulário. */
function readHeader(formData: FormData): Partial<Record<QuoteFormKey, string>> {
  const values: Partial<Record<QuoteFormKey, string>> = {};
  for (const key of QUOTE_KEYS) {
    const value = formData.get(key);
    values[key] = typeof value === "string" ? value : "";
  }
  return values;
}

function itemFieldName(key: QuoteItemFormKey, index: number) {
  const suffix = key.charAt(0).toUpperCase() + key.slice(1);
  return `item${suffix}_${index}`;
}

function hasItemAt(formData: FormData, index: number) {
  return ITEM_KEYS.some((key) => formData.has(itemFieldName(key, index)));
}

function readItem(formData: FormData, index: number): QuoteItemFormValues {
  const item: QuoteItemFormValues = {};
  for (const key of ITEM_KEYS) {
    const value = formData.get(itemFieldName(key, index));
    item[key] = typeof value === "string" ? value : "";
  }
  return item;
}

/**
 * Lê o cabeçalho e os itens indexados (itemName_0, itemQuantity_0, ...).
 * Para no primeiro índice que não tiver nenhum campo.
 */
function readQuoteForm(formData: FormData): QuoteFormValues {
  const items: QuoteItemFormValues[] = [];
  for (let index = 0; hasItemAt(formData, index); index++) {
    items.push(readItem(formData, index));
  }
  return { ...readHeader(formData), items };
}

function revalidateQuotePaths(slug: string, quoteId?: string, ...clientIds: Array<string | null | undefined>) {
  revalidatePath(`/app/${slug}/quotes`);
  if (quoteId) {
    revalidatePath(`/app/${slug}/quotes/${quoteId}`);
    revalidatePath(`/app/${slug}/quotes/${quoteId}/edit`);
  }
  const unique = [...new Set(clientIds.filter((id): id is string => !!id))];
  for (const clientId of unique) {
    revalidatePath(`/app/${slug}/clients/${clientId}`);
  }
}

async function revalidateSavedQuote(slug: string, quoteId: string, ...extraClientIds: Array<string | null | undefined>) {
  const { quote } = await getQuote(slug, quoteId);
  revalidateQuotePaths(slug, quoteId, quote.clientId, ...extraClientIds);
}

export async function createQuoteAction(
  slug: string,
  _prev: QuoteFormState,
  formData: FormData,
): Promise<QuoteFormState> {
  const values = readQuoteForm(formData);
  const result = await createQuote(slug, values);
  if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors, values };

  revalidateQuotePaths(slug, result.id, values.clientId);
  redirect(`/app/${slug}/quotes`);
}

export async function updateQuoteAction(
  slug: string,
  quoteId: string,
  _prev: QuoteFormState,
  formData: FormData,
): Promise<QuoteFormState> {
  const values = readQuoteForm(formData);
  const previousClientId = (await getQuote(slug, quoteId)).quote.clientId;
  const result = await updateQuote(slug, quoteId, values);
  if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors, values };

  revalidateQuotePaths(slug, quoteId, previousClientId, values.clientId);
  redirect(`/app/${slug}/quotes`);
}

export async function archiveQuoteAction(
  slug: string,
  quoteId: string,
): Promise<QuoteStatusActionState> {
  const result = await archiveQuote(slug, quoteId);
  if (!result.ok) return { error: result.error };
  await revalidateSavedQuote(slug, quoteId);
  return {};
}

export async function restoreQuoteAction(slug: string, quoteId: string) {
  await restoreQuote(slug, quoteId);
  await revalidateSavedQuote(slug, quoteId);
}

export async function sendQuoteAction(
  slug: string,
  quoteId: string,
): Promise<QuoteStatusActionState> {
  const result = await sendQuote(slug, quoteId);
  if (!result.ok) return { error: result.error };
  await revalidateSavedQuote(slug, quoteId);
  return {};
}

export async function acceptQuoteAction(
  slug: string,
  quoteId: string,
): Promise<QuoteStatusActionState> {
  const result = await acceptQuote(slug, quoteId);
  if (!result.ok) return { error: result.error };
  await revalidateSavedQuote(slug, quoteId);
  revalidatePath(`/app/${slug}/contracts`);
  return {};
}

export async function rejectQuoteAction(
  slug: string,
  quoteId: string,
): Promise<QuoteStatusActionState> {
  const result = await rejectQuote(slug, quoteId);
  if (!result.ok) return { error: result.error };
  await revalidateSavedQuote(slug, quoteId);
  return {};
}

export async function expireQuoteAction(
  slug: string,
  quoteId: string,
): Promise<QuoteStatusActionState> {
  const result = await expireQuote(slug, quoteId);
  if (!result.ok) return { error: result.error };
  await revalidateSavedQuote(slug, quoteId);
  return {};
}
