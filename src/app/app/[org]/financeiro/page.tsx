import Link from "next/link";
import { connection } from "next/server";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getSourceQuoteNumber } from "@/lib/contracts";
import {
  listReceivableClientOptions,
  listReceivablesForPage,
  summarizeReceivables,
} from "@/lib/finance";
import { isOverdue, todayDateOnly, type ReceivableStatus } from "@/lib/finance/status";
import { formatBRL } from "@/lib/money";
import { formatDateOnly, RECEIVABLE_STATUS_LABELS, receivableStatusVariant } from "./format";
import { ReceivableActions } from "./receivable-actions";

export const instant = false;

type Search = {
  status?: string | string[];
  overdue?: string | string[];
  clientId?: string | string[];
  contractId?: string | string[];
  quoteId?: string | string[];
};

type Filters = {
  status?: ReceivableStatus;
  overdue: boolean;
  clientId?: string;
  contractId?: string;
  quoteId?: string;
};

function parseUuidParam(value: string | string[] | undefined): string | undefined {
  const raw = firstParam(value);
  return raw && z.uuid().safeParse(raw).success ? raw : undefined;
}

function firstParam(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw && raw.length > 0 ? raw : undefined;
}

function parseFilters(searchParams: Search): Filters {
  const statusRaw = firstParam(searchParams.status);
  const status =
    statusRaw === "pending" || statusRaw === "paid" || statusRaw === "cancelled" ? statusRaw : undefined;
  const overdueRaw = firstParam(searchParams.overdue);
  const overdue = overdueRaw === "1" || overdueRaw === "true";
  return {
    status,
    overdue,
    clientId: parseUuidParam(searchParams.clientId),
    contractId: parseUuidParam(searchParams.contractId),
    quoteId: parseUuidParam(searchParams.quoteId),
  };
}

function filterHref(slug: string, next: Filters): string {
  const params = new URLSearchParams();
  if (next.overdue) {
    params.set("overdue", "1");
  } else if (next.status) {
    params.set("status", next.status);
  }
  if (next.clientId) params.set("clientId", next.clientId);
  if (next.contractId) params.set("contractId", next.contractId);
  if (next.quoteId) params.set("quoteId", next.quoteId);
  const qs = params.toString();
  return qs ? `/app/${slug}/financeiro?${qs}` : `/app/${slug}/financeiro`;
}

const STATUS_TABS: { value?: ReceivableStatus; label: string }[] = [
  { value: undefined, label: "Todos" },
  { value: "pending", label: "Pendente" },
  { value: "paid", label: "Paga" },
  { value: "cancelled", label: "Cancelada" },
];

export default async function FinanceiroPage({
  params,
  searchParams,
}: {
  params: Promise<{ org: string }>;
  searchParams: Promise<Search>;
}) {
  await connection();
  const { org: slug } = await params;
  const parsed = parseFilters(await searchParams);
  const listOptions = {
    status: parsed.overdue ? undefined : parsed.status,
    overdue: parsed.overdue || undefined,
    clientId: parsed.clientId,
    contractId: parsed.contractId,
    quoteId: parsed.quoteId,
  };

  const [totals, clients, items, quoteNumber] = await Promise.all([
    summarizeReceivables(slug),
    listReceivableClientOptions(slug),
    listReceivablesForPage(slug, listOptions),
    parsed.quoteId ? getSourceQuoteNumber(slug, parsed.quoteId) : Promise.resolve(null),
  ]);
  const today = todayDateOnly();
  const hasFilters = Boolean(
    parsed.status || parsed.overdue || parsed.clientId || parsed.contractId || parsed.quoteId,
  );

  let contextFilterLabel: string | null = null;
  if (parsed.contractId) {
    const number = items.find((item) => item.contractId === parsed.contractId)?.contractNumber;
    contextFilterLabel = number != null ? `Filtrando pelo contrato Nº ${number}` : "Filtrando por um contrato";
  } else if (parsed.quoteId) {
    contextFilterLabel =
      quoteNumber != null ? `Filtrando pelo orçamento nº ${quoteNumber}` : "Filtrando por um orçamento";
  }

  const clearContextHref = filterHref(slug, {
    status: parsed.status,
    overdue: parsed.overdue,
    clientId: parsed.clientId,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Financeiro</h1>
          <p className="text-sm text-muted-foreground">Parcelas geradas na assinatura dos contratos.</p>
        </div>
        <Button size="sm" nativeButton={false} render={<Link href={`/app/${slug}/financeiro/analise`} />}>
          Ver análise
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">Pendente</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{formatBRL(totals.pendingCents)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">Em atraso</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{formatBRL(totals.overdueCents)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">Recebido neste mês</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{formatBRL(totals.receivedThisMonthCents)}</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <nav className="flex flex-wrap gap-1" aria-label="Filtros de status">
          {STATUS_TABS.map((tab) => {
            const current = !parsed.overdue && parsed.status === tab.value;
            return (
              <Link
                key={tab.label}
                href={filterHref(slug, {
                  status: tab.value,
                  overdue: false,
                  clientId: parsed.clientId,
                  contractId: parsed.contractId,
                  quoteId: parsed.quoteId,
                })}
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
          <Link
            href={filterHref(slug, {
              status: parsed.overdue ? parsed.status : undefined,
              overdue: !parsed.overdue,
              clientId: parsed.clientId,
              contractId: parsed.contractId,
              quoteId: parsed.quoteId,
            })}
            aria-current={parsed.overdue ? "page" : undefined}
            className={
              parsed.overdue
                ? "rounded-md bg-muted px-3 py-1.5 text-sm font-medium"
                : "rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground"
            }
          >
            Em atraso
          </Link>
        </nav>

        <form method="get" className="flex flex-wrap items-end gap-2">
          {parsed.status && !parsed.overdue ? <input type="hidden" name="status" value={parsed.status} /> : null}
          {parsed.overdue ? <input type="hidden" name="overdue" value="1" /> : null}
          {parsed.contractId ? <input type="hidden" name="contractId" value={parsed.contractId} /> : null}
          {parsed.quoteId ? <input type="hidden" name="quoteId" value={parsed.quoteId} /> : null}
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Cliente</span>
            <select
              name="clientId"
              defaultValue={parsed.clientId ?? ""}
              className="h-9 rounded-md border bg-background px-3 text-sm"
            >
              <option value="">Todos os clientes</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" size="sm">
            Filtrar
          </Button>
        </form>
      </div>

      {contextFilterLabel ? (
        <p className="text-sm text-muted-foreground">
          {contextFilterLabel}{" "}
          <Link href={clearContextHref} className="underline-offset-4 hover:underline">
            Limpar
          </Link>
        </p>
      ) : null}

      {items.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          <p>{hasFilters ? "Nenhuma parcela encontrada." : "Nenhuma parcela ainda."}</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cliente</TableHead>
                <TableHead>Contrato</TableHead>
                <TableHead>Parcela</TableHead>
                <TableHead>Vencimento</TableHead>
                <TableHead>Valor</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => {
                const overdue = isOverdue({ status: item.status, dueDate: item.dueDate, today });
                return (
                  <TableRow key={item.id}>
                    <TableCell>
                      <Link
                        href={`/app/${slug}/clients/${item.clientId}`}
                        className="underline-offset-4 hover:underline"
                      >
                        {item.clientName}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/app/${slug}/contracts/${item.contractId}`}
                        className="underline-offset-4 hover:underline"
                      >
                        Nº {item.contractNumber}
                      </Link>
                    </TableCell>
                    <TableCell>{item.label}</TableCell>
                    <TableCell>{formatDateOnly(item.dueDate)}</TableCell>
                    <TableCell>{formatBRL(item.amountCents)}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={receivableStatusVariant(item.status)}>
                          {RECEIVABLE_STATUS_LABELS[item.status]}
                        </Badge>
                        {overdue ? <Badge variant="destructive">Em atraso</Badge> : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      <ReceivableActions
                        slug={slug}
                        receivableId={item.id}
                        status={item.status}
                        dueDate={item.dueDate}
                        label={item.label}
                        amountCents={item.amountCents}
                        clientId={item.clientId}
                        contractId={item.contractId}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
