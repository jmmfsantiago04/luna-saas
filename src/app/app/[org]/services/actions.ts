"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  archiveService,
  createService,
  restoreService,
  updateService,
  type ServiceFieldErrors,
} from "@/lib/services";
import {
  upsertCommercialSettings,
  type SettingsFieldErrors,
} from "@/lib/services/settings";

const SERVICE_KEYS = [
  "name",
  "description",
  "durationHours",
  "price",
  "extraHourPrice",
  "plusTravel",
  "deliverables",
] as const;

const SETTINGS_KEYS = [
  "reservationPercent",
  "cashDiscountPercent",
  "storiesDeliveryDays",
  "galleryDeliveryDays",
  "alignmentDaysBefore",
  "notes",
] as const;

export type ServiceFormKey = (typeof SERVICE_KEYS)[number];
export type ServiceFormValues = Partial<Record<ServiceFormKey, string>>;

export type ServiceFormState = {
  error?: string;
  fieldErrors?: ServiceFieldErrors;
  values?: ServiceFormValues;
};

export type SettingsFormKey = (typeof SETTINGS_KEYS)[number];
export type SettingsFormValues = Partial<Record<SettingsFormKey, string>>;

export type SettingsFormState = {
  error?: string;
  fieldErrors?: SettingsFieldErrors;
  values?: SettingsFormValues;
  ok?: boolean;
  message?: string;
};

/** Só lê as chaves conhecidas: o organizationId nunca vem do formulário. */
function readValues<K extends string>(formData: FormData, keys: readonly K[]): Partial<Record<K, string>> {
  const values: Partial<Record<K, string>> = {};
  for (const key of keys) {
    const value = formData.get(key);
    values[key] = typeof value === "string" ? value : "";
  }
  return values;
}

function revalidateServicePaths(slug: string, serviceId?: string) {
  revalidatePath(`/app/${slug}/services`);
  if (serviceId) {
    revalidatePath(`/app/${slug}/services/${serviceId}`);
    revalidatePath(`/app/${slug}/services/${serviceId}/edit`);
  }
}

export async function createServiceAction(
  slug: string,
  _prev: ServiceFormState,
  formData: FormData,
): Promise<ServiceFormState> {
  const values = readValues(formData, SERVICE_KEYS);
  const result = await createService(slug, values);
  if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors, values };

  revalidateServicePaths(slug);
  redirect(`/app/${slug}/services`);
}

export async function updateServiceAction(
  slug: string,
  serviceId: string,
  _prev: ServiceFormState,
  formData: FormData,
): Promise<ServiceFormState> {
  const values = readValues(formData, SERVICE_KEYS);
  const result = await updateService(slug, serviceId, values);
  if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors, values };

  revalidateServicePaths(slug, serviceId);
  redirect(`/app/${slug}/services`);
}

export async function archiveServiceAction(slug: string, serviceId: string) {
  await archiveService(slug, serviceId);
  revalidateServicePaths(slug, serviceId);
}

export async function restoreServiceAction(slug: string, serviceId: string) {
  await restoreService(slug, serviceId);
  revalidateServicePaths(slug, serviceId);
}

export async function upsertCommercialSettingsAction(
  slug: string,
  _prev: SettingsFormState,
  formData: FormData,
): Promise<SettingsFormState> {
  const values = readValues(formData, SETTINGS_KEYS);
  const result = await upsertCommercialSettings(slug, values);
  if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors, values };

  revalidatePath(`/app/${slug}/services`);
  revalidatePath(`/app/${slug}/services/settings`);
  return { ok: true, message: "Salvo" };
}
