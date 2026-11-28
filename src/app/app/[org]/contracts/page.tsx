import Link from "next/link";
import { connection } from "next/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listContracts, type ContractRow } from "@/lib/contracts";
import { formatBRL } from "@/lib/money";
import { ContractActions } from "./contract-actions";
import { CONTRACT_STATUS_LABELS, contractStatusVariant, formatDateOnly } from "./format";

export const instant = false;

type Status = "active" | "archived";

function parseStatus(searchParams: { status?: string | string[] }): Status {
  const raw = searchParams.status;
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === "archived" ? "archived" : "active";
}

function statusHref(slug: string, status: Status) {
  return status === "archived" ? `/app/${slug}/contracts?status=archived` : `/app/${slug}/contracts`;
}

function ContractLink({
  slug,
  contract,
  children,
}: {
  slug: string;
  contract: ContractRow;
  children: React.ReactNode;
}) {
  return (
    <Link href={`/app/${slug}/contracts/${contract.id}`} className="underline-offset-4 hover:underline">
      {children}
    </Link>
  );
}

export default async function ContractsPage({
  params,
  searchParams,
}: {
  params: Promise<{ org: string }>;
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  await connection();
  const { org: slug } = await params;
  const status = parseStatus(await searchParams);
  const items = await listContracts(slug, { archived: status === "archived" });

  const tabs: { value: Status; label: string }[] = [
    { value: "active", label: "Ativos" },
    { value: "archived", label: "Arquivados" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Contratos</h1>
          <p className="text-sm text-muted-foreground">Contratos criados a partir de orçamentos aceitos.</p>
        </div>
        <Button variant="outline" nativeButton={false} render={<Link href={`/app/${slug}/contracts/template`} />}>
          Modelo de contrato
        </Button>
      </div>

      <nav className="flex gap-1" aria-label="Status dos contratos">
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

      {items.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          {status === "archived" ? (
            <p>Nenhum contrato arquivado.</p>
          ) : (
            <>
              <p>Nenhum contrato ainda.</p>
              <p className="mx-auto mt-1 max-w-md">
                Contratos nascem de orçamentos aceitos: quando um orçamento é aceito, o contrato é criado a partir
                dele, com as cláusulas do seu modelo de contrato.
              </p>
              <Link href={`/app/${slug}/quotes`} className="mt-3 inline-block underline">
                Ver orçamentos
              </Link>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="grid gap-3 md:hidden">
            {items.map((contract) => (
              <Card key={contract.id} size="sm">
                <CardHeader>
                  <CardTitle>
                    <ContractLink slug={slug} contract={contract}>
                      Nº {contract.number} · {contract.title ?? "Sem título"}
                    </ContractLink>
                  </CardTitle>
                  <CardDescription>
                    {contract.clientNameSnapshot} · {formatBRL(contract.totalCents)} · Evento{" "}
                    {formatDateOnly(contract.eventDate)}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Badge variant={contractStatusVariant(contract.status)}>
                    {CONTRACT_STATUS_LABELS[contract.status]}
                  </Badge>
                  <ContractActions
                    slug={slug}
                    contractId={contract.id}
                    status={contract.status}
                    archived={contract.archivedAt !== null}
                    label={`Nº ${contract.number}`}
                  />
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="hidden overflow-x-auto rounded-lg border md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nº</TableHead>
                  <TableHead>Título</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead>Evento</TableHead>
                  <TableHead>Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((contract) => (
                  <TableRow key={contract.id}>
                    <TableCell className="font-medium">
                      <ContractLink slug={slug} contract={contract}>
                        {contract.number}
                      </ContractLink>
                    </TableCell>
                    <TableCell>
                      <ContractLink slug={slug} contract={contract}>
                        {contract.title ?? "Sem título"}
                      </ContractLink>
                    </TableCell>
                    <TableCell>{contract.clientNameSnapshot}</TableCell>
                    <TableCell>
                      <Badge variant={contractStatusVariant(contract.status)}>
                        {CONTRACT_STATUS_LABELS[contract.status]}
                      </Badge>
                    </TableCell>
                    <TableCell>{formatBRL(contract.totalCents)}</TableCell>
                    <TableCell>{formatDateOnly(contract.eventDate)}</TableCell>
                    <TableCell>
                      <ContractActions
                        slug={slug}
                        contractId={contract.id}
                        status={contract.status}
                        archived={contract.archivedAt !== null}
                        label={`Nº ${contract.number}`}
                      />
                    </TableCell>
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
