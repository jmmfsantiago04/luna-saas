"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  archiveContract,
  cancelContract,
  createContractFromQuote,
  getContract,
  markContractSigned,
  restoreContract,
  saveDefaultTemplate,
  sendContract,
  updateContractDraft,
  type ContractFieldErrors,
} from "@/lib/contracts";

const CLAUSE_KEYS = ["title", "body"] as const;

export type ContractClauseFormKey = (typeof CLAUSE_KEYS)[number];
export type ContractClauseFormValues = Partial<Record<ContractClauseFormKey, string>>;

export type TemplateFormValues = {
  name: string;
  clauses: ContractClauseFormValues[];
};

export type ContractDraftFormValues = {
  title: string;
  notes: string;
  clauses: ContractClauseFormValues[];
};

export type TemplateFormState = {
  error?: string;
  fieldErrors?: ContractFieldErrors;
  values?: TemplateFormValues;
};

export type ContractDraftFormState = {
  error?: string;
  fieldErrors?: ContractFieldErrors;
  values?: ContractDraftFormValues;
};

export type ContractStatusActionState = {
  ok: boolean;
  error?: string;
};

function clauseFieldName(key: ContractClauseFormKey, index: number) {
  const suffix = key.charAt(0).toUpperCase() + key.slice(1);
  return `clause${suffix}_${index}`;
}

function hasClauseAt(formData: FormData, index: number) {
  return CLAUSE_KEYS.some((key) => formData.has(clauseFieldName(key, index)));
}

function readClause(formData: FormData, index: number): ContractClauseFormValues {
  const clause: ContractClauseFormValues = {};
  for (const key of CLAUSE_KEYS) {
    const value = formData.get(clauseFieldName(key, index));
    clause[key] = typeof value === "string" ? value : "";
  }
  return clause;
}

/**
 * Lê as cláusulas indexadas (clauseTitle_0, clauseBody_0, ...).
 * Para no primeiro índice que não tiver nenhum campo.
 * Usada pelo modelo e pelo rascunho do contrato.
 */
function readClausesForm(formData: FormData): ContractClauseFormValues[] {
  const clauses: ContractClauseFormValues[] = [];
  for (let index = 0; hasClauseAt(formData, index); index++) {
    clauses.push(readClause(formData, index));
  }
  return clauses;
}

function readString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function revalidateContractPaths(
  slug: string,
  contractId?: string,
  quoteId?: string | null,
  ...clientIds: Array<string | null | undefined>
) {
  revalidatePath(`/app/${slug}/contracts`);
  if (contractId) {
    revalidatePath(`/app/${slug}/contracts/${contractId}`);
    revalidatePath(`/app/${slug}/contracts/${contractId}/edit`);
  }
  if (quoteId) {
    revalidatePath(`/app/${slug}/quotes/${quoteId}`);
  }
  const unique = [...new Set(clientIds.filter((id): id is string => !!id))];
  for (const clientId of unique) {
    revalidatePath(`/app/${slug}/clients/${clientId}`);
  }
}

async function revalidateSavedContract(slug: string, contractId: string) {
  const { contract } = await getContract(slug, contractId);
  revalidateContractPaths(slug, contractId, contract.quoteId, contract.clientId);
}

export async function saveTemplateAction(
  slug: string,
  _prev: TemplateFormState,
  formData: FormData,
): Promise<TemplateFormState> {
  const values: TemplateFormValues = {
    name: readString(formData, "name"),
    clauses: readClausesForm(formData),
  };
  const result = await saveDefaultTemplate(slug, values);
  if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors, values };

  revalidatePath(`/app/${slug}/contracts/template`);
  return {};
}

export async function updateContractDraftAction(
  slug: string,
  contractId: string,
  _prev: ContractDraftFormState,
  formData: FormData,
): Promise<ContractDraftFormState> {
  const values: ContractDraftFormValues = {
    title: readString(formData, "title"),
    notes: readString(formData, "notes"),
    clauses: readClausesForm(formData),
  };
  const result = await updateContractDraft(slug, contractId, values);
  if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors, values };

  await revalidateSavedContract(slug, contractId);
  redirect(`/app/${slug}/contracts/${contractId}`);
}

export async function sendContractAction(
  slug: string,
  contractId: string,
): Promise<ContractStatusActionState> {
  const result = await sendContract(slug, contractId);
  if (!result.ok) return { ok: false, error: result.error };
  await revalidateSavedContract(slug, contractId);
  return { ok: true };
}

export async function markContractSignedAction(
  slug: string,
  contractId: string,
): Promise<ContractStatusActionState> {
  const result = await markContractSigned(slug, contractId);
  if (!result.ok) return { ok: false, error: result.error };
  await revalidateSavedContract(slug, contractId);
  return { ok: true };
}

export async function cancelContractAction(
  slug: string,
  contractId: string,
): Promise<ContractStatusActionState> {
  const result = await cancelContract(slug, contractId);
  if (!result.ok) return { ok: false, error: result.error };
  await revalidateSavedContract(slug, contractId);
  return { ok: true };
}

export async function archiveContractAction(
  slug: string,
  contractId: string,
): Promise<ContractStatusActionState> {
  const result = await archiveContract(slug, contractId);
  if (!result.ok) return { ok: false, error: result.error };
  await revalidateSavedContract(slug, contractId);
  return { ok: true };
}

export async function restoreContractAction(slug: string, contractId: string) {
  await restoreContract(slug, contractId);
  await revalidateSavedContract(slug, contractId);
}

export async function createContractFromQuoteAction(
  slug: string,
  quoteId: string,
): Promise<ContractStatusActionState> {
  const result = await createContractFromQuote(slug, quoteId);
  if (!result.ok) return { ok: false, error: result.error };

  await revalidateSavedContract(slug, result.id);
  redirect(`/app/${slug}/contracts/${result.id}`);
}
