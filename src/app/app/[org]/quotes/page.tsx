import Link from "next/link";
import { connection } from "next/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getOpenContractsByQuoteIds } from "@/lib/contracts";
import { formatBRL } from "@/lib/money";
import { listQuoteClientNames, listQuotes, type QuoteRow } from "@/lib/quotes";
import {
  QUOTE_STATUS_LABELS,
  formatDateOnly,
  quoteStatusVariant,
} from "./format";
import { QuoteContractRef } from "./quote-contract-ref";
import { QuoteActions } from "./quote-actions";

export const instant = false;

type Status = "active" | "archived";

function parseStatus(searchParams: { status?: string | string[] }): Status {
  const raw = searchParams.status;
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === "archived" ? "archived" : "active";
}

function statusHref(slug: string, status: Status) {
  return status === "archived" ? `/app/${slug}/quotes?status=archived` : `/app/${slug}/quotes`;
}

function detailHref(slug: string, id: string) {
  return `/app/${slug}/quotes/${id}`;
}

function StatusBadges({
  slug,
  quote,
  contract,
}: {
  slug: string;
  quote: QuoteRow;
  contract?: { id: string; number: number } | null;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Badge variant={quoteStatusVariant(quote.status)}>{QUOTE_STATUS_LABELS[quote.status]}</Badge>
      <QuoteContractRef slug={slug} status={quote.status} contract={contract} />
    </div>
  );
}

function QuoteLink({ slug, quote, children }: { slug: string; quote: QuoteRow; children: React.ReactNode }) {
  return (
    <Link href={detailHref(slug, quote.id)} className="underline-offset-4 hover:underline">
      {children}
    </Link>
  );
}

export default async function QuotesPage({
  params,
  searchParams,
}: {
  params: Promise<{ org: string }>;
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  await connection();
  const { org: slug } = await params;
  const status = parseStatus(await searchParams);
  const [items, clientNames] = await Promise.all([
    listQuotes(slug, { status }),
    listQuoteClientNames(slug),
  ]);
  const openContracts = await getOpenContractsByQuoteIds(
    slug,
    items.map((quote) => quote.id),
  );

  const tabs: { value: Status; label: string }[] = [
    { value: "active", label: "Ativos" },
    { value: "archived", label: "Arquivados" },
  ];

  let emptyMessage: string | null = null;
  if (items.length === 0) {
    emptyMessage =
      status === "archived" ? "Nenhum orçamento arquivado." : "Nenhum orçamento criado ainda.";
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Orçamentos</h1>
          <p className="text-sm text-muted-foreground">Propostas comerciais para os seus clientes.</p>
        </div>
        <Button nativeButton={false} render={<Link href={`/app/${slug}/quotes/new`} />}>
          Novo orçamento
        </Button>
      </div>

      <nav className="flex gap-1" aria-label="Status dos orçamentos">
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
            <Link href={`/app/${slug}/quotes/new`} className="mt-2 inline-block underline">
              Criar o primeiro
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className="grid gap-3 md:hidden">
            {items.map((quote) => (
              <Card key={quote.id} size="sm">
                <CardHeader>
                  <CardTitle>
                    <QuoteLink slug={slug} quote={quote}>
                      Nº {quote.number} · {quote.title ?? "Sem título"}
                    </QuoteLink>
                  </CardTitle>
                  <CardDescription>
                    {clientNames[quote.clientId] ?? "Cliente removido"} · Evento {formatDateOnly(quote.eventDate)} ·{" "}
                    {formatBRL(quote.totalCents)}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <StatusBadges slug={slug} quote={quote} contract={openContracts[quote.id]} />
                  <QuoteActions
                    slug={slug}
                    quoteId={quote.id}
                    status={quote.status}
                    archived={quote.archivedAt !== null}
                    label={`Nº ${quote.number}`}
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
                  <TableHead>Evento</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead>Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((quote) => (
                  <TableRow key={quote.id}>
                    <TableCell className="font-medium">
                      <QuoteLink slug={slug} quote={quote}>{quote.number}</QuoteLink>
                    </TableCell>
                    <TableCell>
                      <QuoteLink slug={slug} quote={quote}>{quote.title ?? "Sem título"}</QuoteLink>
                    </TableCell>
                    <TableCell>{clientNames[quote.clientId] ?? "Cliente removido"}</TableCell>
                    <TableCell>
                      <StatusBadges slug={slug} quote={quote} contract={openContracts[quote.id]} />
                    </TableCell>
                    <TableCell>{formatDateOnly(quote.eventDate)}</TableCell>
                    <TableCell>{formatBRL(quote.totalCents)}</TableCell>
                    <TableCell>
                      <QuoteActions
                        slug={slug}
                        quoteId={quote.id}
                        status={quote.status}
                        archived={quote.archivedAt !== null}
                        label={`Nº ${quote.number}`}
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
