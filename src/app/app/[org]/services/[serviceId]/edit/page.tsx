import Link from "next/link";
import { connection } from "next/server";
import { Badge } from "@/components/ui/badge";
import { formatBRL } from "@/lib/money";
import { getService } from "@/lib/services";
import { updateServiceAction, type ServiceFormValues } from "../../actions";
import { ArchiveButton } from "../../archive-button";
import { ServiceForm } from "../../service-form";

export const instant = false;

function centsToInput(cents: number | null): string {
  if (cents === null) return "";
  return formatBRL(cents)
    .replace(/^R\$\s*/u, "")
    .replace(/[\u00a0\u202f]/g, " ")
    .trim();
}

export default async function EditServicePage({
  params,
}: {
  params: Promise<{ org: string; serviceId: string }>;
}) {
  await connection();
  const { org: slug, serviceId } = await params;
  const service = await getService(slug, serviceId);
  const archived = service.archivedAt !== null;
  const listHref = archived ? `/app/${slug}/services?status=archived` : `/app/${slug}/services`;
  const hours = service.durationMinutes / 60;
  const durationHours = Number.isInteger(hours) ? String(hours) : String(hours);

  const initial: ServiceFormValues = {
    name: service.name,
    description: service.description ?? "",
    durationHours,
    price: centsToInput(service.priceCents),
    extraHourPrice: centsToInput(service.extraHourPriceCents),
    plusTravel: service.plusTravel ? "on" : "",
    deliverables: service.deliverables.join("\n"),
  };

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href={listHref} className="text-sm text-muted-foreground hover:text-foreground">
            ← Voltar para serviços
          </Link>
          <h1 className="mt-2 text-2xl font-semibold">Editar {service.name}</h1>
          {archived && (
            <Badge variant="outline" className="mt-2">
              Arquivado
            </Badge>
          )}
        </div>
        <ArchiveButton slug={slug} serviceId={service.id} name={service.name} archived={archived} />
      </div>
      <ServiceForm
        action={updateServiceAction.bind(null, slug, service.id)}
        initial={initial}
        submitLabel="Salvar alterações"
        cancelHref={listHref}
      />
    </div>
  );
}
