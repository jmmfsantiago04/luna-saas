import Link from "next/link";
import { connection } from "next/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatBRL } from "@/lib/money";
import { listServices, type ServiceRow } from "@/lib/services";

export const instant = false;

type Status = "active" | "archived";

function parseStatus(searchParams: { status?: string | string[] }): Status {
  const raw = searchParams.status;
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === "archived" ? "archived" : "active";
}

function statusHref(slug: string, status: Status) {
  return status === "archived" ? `/app/${slug}/services?status=archived` : `/app/${slug}/services`;
}

function editHref(slug: string, id: string) {
  return `/app/${slug}/services/${id}/edit`;
}

function durationLabel(minutes: number) {
  const hours = minutes / 60;
  const value = Number.isInteger(hours) ? String(hours) : hours.toFixed(1).replace(".", ",");
  return value === "1" ? "1 hora" : `${value} horas`;
}

function deliverablesLabel(count: number) {
  if (count === 0) return "Nenhuma entrega";
  if (count === 1) return "1 entrega";
  return `${count} entregas`;
}

function ServiceMeta({ service }: { service: ServiceRow }) {
  return (
    <>
      {service.plusTravel && <Badge variant="secondary">+ deslocamento</Badge>}
      <span className="text-sm text-muted-foreground">{deliverablesLabel(service.deliverables.length)}</span>
    </>
  );
}

export default async function ServicesPage({
  params,
  searchParams,
}: {
  params: Promise<{ org: string }>;
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  await connection();
  const { org: slug } = await params;
  const status = parseStatus(await searchParams);
  const items = await listServices(slug, { status });

  const tabs: { value: Status; label: string }[] = [
    { value: "active", label: "Ativos" },
    { value: "archived", label: "Arquivados" },
  ];

  let emptyMessage: string | null = null;
  if (items.length === 0) {
    emptyMessage =
      status === "archived" ? "Nenhum serviço arquivado." : "Nenhum serviço cadastrado ainda.";
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Serviços</h1>
          <p className="text-sm text-muted-foreground">Catálogo de serviços da sua organização.</p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="outline" nativeButton={false} render={<Link href={`/app/${slug}/services/settings`} />}>
            Condições comerciais
          </Button>
          <Button nativeButton={false} render={<Link href={`/app/${slug}/services/new`} />}>Novo serviço</Button>
        </div>
      </div>

      <nav className="flex gap-1" aria-label="Status dos serviços">
        {tabs.map((tab) => {
          const current = tab.value === status;
          return (
            <Link
              key={tab.value}
              href={statusHref(slug, tab.value)}
              aria-current={current ? "page" : undefined}
              className={
                current
                  ? "rounded-md bg-muted px-3 py-1.5 text-sm font-medium"
                  : "rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground"
              }
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>

      {emptyMessage ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          <p>{emptyMessage}</p>
          {status === "active" && (
            <Link href={`/app/${slug}/services/new`} className="mt-2 inline-block underline">
              Cadastrar o primeiro
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className="grid gap-3 md:hidden">
            {items.map((service) => (
              <Link key={service.id} href={editHref(slug, service.id)} className="block">
                <Card size="sm">
                  <CardHeader>
                    <CardTitle>{service.name}</CardTitle>
                    <CardDescription>
                      {durationLabel(service.durationMinutes)} · {formatBRL(service.priceCents)}
                      {service.extraHourPriceCents !== null
                        ? ` · Hora extra ${formatBRL(service.extraHourPriceCents)}`
                        : ""}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-wrap items-center gap-2">
                    <ServiceMeta service={service} />
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>

          <div className="hidden overflow-x-auto rounded-lg border md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Duração</TableHead>
                  <TableHead>Preço</TableHead>
                  <TableHead>Hora extra</TableHead>
                  <TableHead>Deslocamento</TableHead>
                  <TableHead>Entregas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((service) => (
                  <TableRow key={service.id}>
                    <TableCell className="font-medium">
                      <Link href={editHref(slug, service.id)} className="underline-offset-4 hover:underline">
                        {service.name}
                      </Link>
                    </TableCell>
                    <TableCell>{durationLabel(service.durationMinutes)}</TableCell>
                    <TableCell>{formatBRL(service.priceCents)}</TableCell>
                    <TableCell>
                      {service.extraHourPriceCents !== null
                        ? formatBRL(service.extraHourPriceCents)
                        : "—"}
                    </TableCell>
                    <TableCell>
                      {service.plusTravel ? (
                        <Badge variant="secondary">+ deslocamento</Badge>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell>{deliverablesLabel(service.deliverables.length)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}
