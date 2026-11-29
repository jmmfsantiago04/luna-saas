import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { type ReceivableListItem } from "@/lib/finance";
import { isOverdue, todayDateOnly } from "@/lib/finance/status";
import { summarizeReceivableRows } from "@/lib/finance/totals";
import { formatBRL } from "@/lib/money";
import { formatDateOnly, RECEIVABLE_STATUS_LABELS, receivableStatusVariant } from "./format";
import { ReceivableActions } from "./receivable-actions";

export function ReceivablesSection({
  slug,
  title = "Financeiro",
  items,
  emptyMessage,
  financeHref,
  showClient = true,
  showContract = true,
  showActions = true,
}: {
  slug: string;
  title?: string;
  items: ReceivableListItem[];
  emptyMessage: string;
  financeHref: string;
  showClient?: boolean;
  showContract?: boolean;
  showActions?: boolean;
}) {
  const totals = summarizeReceivableRows(items);
  const today = todayDateOnly();

  return (
    <section className="space-y-4 rounded-lg border p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold uppercase text-muted-foreground">{title}</h2>
          {items.length > 0 ? (
            <p className="text-sm text-muted-foreground">
              Pendente {formatBRL(totals.pendingCents)} · Em atraso {formatBRL(totals.overdueCents)} · Recebido
              neste mês {formatBRL(totals.receivedThisMonthCents)}
            </p>
          ) : null}
        </div>
        <Button size="sm" variant="outline" nativeButton={false} render={<Link href={financeHref} />}>
          Ver no financeiro
        </Button>
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyMessage}</p>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                {showClient ? <TableHead>Cliente</TableHead> : null}
                {showContract ? <TableHead>Contrato</TableHead> : null}
                <TableHead>Parcela</TableHead>
                <TableHead>Vencimento</TableHead>
                <TableHead>Valor</TableHead>
                <TableHead>Status</TableHead>
                {showActions ? <TableHead>Ações</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => {
                const overdue = isOverdue({ status: item.status, dueDate: item.dueDate, today });
                return (
                  <TableRow key={item.id}>
                    {showClient ? (
                      <TableCell>
                        <Link
                          href={`/app/${slug}/clients/${item.clientId}`}
                          className="underline-offset-4 hover:underline"
                        >
                          {item.clientName}
                        </Link>
                      </TableCell>
                    ) : null}
                    {showContract ? (
                      <TableCell>
                        <Link
                          href={`/app/${slug}/contracts/${item.contractId}`}
                          className="underline-offset-4 hover:underline"
                        >
                          Nº {item.contractNumber}
                        </Link>
                      </TableCell>
                    ) : null}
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
                    {showActions ? (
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
                    ) : null}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}
