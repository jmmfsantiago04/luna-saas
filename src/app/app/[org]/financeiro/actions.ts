"use server";

import { revalidatePath } from "next/cache";
import {
  cancelReceivable,
  markReceivablePaid,
  undoReceivablePaid,
  updateReceivableDueDate,
  type ReceivableFieldErrors,
} from "@/lib/finance";

export type ReceivableActionState = {
  ok: boolean;
  error?: string;
  fieldErrors?: ReceivableFieldErrors;
};

export type ReceivableActionRefs = {
  clientId?: string | null;
  contractId?: string | null;
};

function revalidateFinancePaths(slug: string, refs?: ReceivableActionRefs) {
  revalidatePath(`/app/${slug}/financeiro`);
  if (refs?.clientId) revalidatePath(`/app/${slug}/clients/${refs.clientId}`);
  if (refs?.contractId) revalidatePath(`/app/${slug}/contracts/${refs.contractId}`);
}

function readString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function markReceivablePaidAction(
  slug: string,
  receivableId: string,
  formData: FormData,
  refs?: ReceivableActionRefs,
): Promise<ReceivableActionState> {
  const paymentMethod = readString(formData, "paymentMethod");
  const result = await markReceivablePaid(slug, receivableId, {
    ...(paymentMethod ? { paymentMethod } : {}),
  });
  if (!result.ok) return { ok: false, error: result.error, fieldErrors: result.fieldErrors };
  revalidateFinancePaths(slug, refs);
  return { ok: true };
}

export async function undoReceivablePaidAction(
  slug: string,
  receivableId: string,
  refs?: ReceivableActionRefs,
): Promise<ReceivableActionState> {
  const result = await undoReceivablePaid(slug, receivableId);
  if (!result.ok) return { ok: false, error: result.error };
  revalidateFinancePaths(slug, refs);
  return { ok: true };
}

export async function cancelReceivableAction(
  slug: string,
  receivableId: string,
  refs?: ReceivableActionRefs,
): Promise<ReceivableActionState> {
  const result = await cancelReceivable(slug, receivableId);
  if (!result.ok) return { ok: false, error: result.error };
  revalidateFinancePaths(slug, refs);
  return { ok: true };
}

export async function updateReceivableDueDateAction(
  slug: string,
  receivableId: string,
  formData: FormData,
  refs?: ReceivableActionRefs,
): Promise<ReceivableActionState> {
  const result = await updateReceivableDueDate(slug, receivableId, {
    dueDate: readString(formData, "dueDate"),
  });
  if (!result.ok) return { ok: false, error: result.error, fieldErrors: result.fieldErrors };
  revalidateFinancePaths(slug, refs);
  return { ok: true };
}
