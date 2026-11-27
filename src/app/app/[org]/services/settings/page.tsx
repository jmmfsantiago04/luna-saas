import Link from "next/link";
import { connection } from "next/server";
import { requireOrg } from "@/lib/auth/org";
import { getCommercialSettings } from "@/lib/services/settings";
import { upsertCommercialSettingsAction, type SettingsFormValues } from "../actions";
import { SettingsForm } from "../settings-form";

export const instant = false;

function optionalNumber(value: number | null): string {
  return value === null ? "" : String(value);
}

export default async function CommercialSettingsPage({
  params,
}: {
  params: Promise<{ org: string }>;
}) {
  await connection();
  const { org: slug } = await params;
  const { org } = await requireOrg(slug);
  const settings = await getCommercialSettings(org.slug);
  const configured = settings !== null;

  const initial: SettingsFormValues = configured
    ? {
        reservationPercent: optionalNumber(settings.reservationPercent),
        cashDiscountPercent: optionalNumber(settings.cashDiscountPercent),
        storiesDeliveryDays: optionalNumber(settings.storiesDeliveryDays),
        galleryDeliveryDays: optionalNumber(settings.galleryDeliveryDays),
        alignmentDaysBefore: optionalNumber(settings.alignmentDaysBefore),
        notes: settings.notes ?? "",
      }
    : {};

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <Link href={`/app/${org.slug}/services`} className="text-sm text-muted-foreground hover:text-foreground">
          ← Voltar para serviços
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">Condições comerciais</h1>
        <p className="text-sm text-muted-foreground">
          Essas condições valem para a organização e podem ser alteradas a qualquer momento.
        </p>
        {!configured && (
          <p className="mt-2 text-sm text-muted-foreground">Não configurado</p>
        )}
      </div>
      <SettingsForm
        action={upsertCommercialSettingsAction.bind(null, org.slug)}
        initial={initial}
        cancelHref={`/app/${org.slug}/services`}
      />
    </div>
  );
}
