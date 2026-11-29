import Link from "next/link";
import { connection } from "next/server";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { loadReceivableAnalytics } from "@/lib/finance";
import { monthKeyFromInstant, monthOverMonthChange } from "@/lib/finance/analytics";
import { formatBRL } from "@/lib/money";
import { PAYMENT_METHOD_LABELS } from "../format";
import { CumulativeReceivedChart, MonthlyComparisonChart } from "./charts";

export const instant = false;

const MONTHS_PT = [
  "jan.",
  "fev.",
  "mar.",
  "abr.",
  "mai.",
  "jun.",
  "jul.",
  "ago.",
  "set.",
  "out.",
  "nov.",
  "dez.",
] as const;

const PERIOD_OPTIONS = [
  { value: "6", label: "Últimos 6 meses" },
  { value: "12", label: "Últimos 12 meses" },
  { value: "year", label: "Ano civil (jan–dez do ano atual na Bahia)" },
] as const;

type Search = {
  period?: string | string[];
};

function firstParam(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw && raw.length > 0 ? raw : undefined;
}

function formatMonthKey(month: string): string {
  const year = month.slice(0, 4);
  const index = Number(month.slice(5, 7)) - 1;
  const name = MONTHS_PT[index];
  return name ? `${name} ${year}` : month;
}

function formatSignedPercent(change: number | null): string {
  if (change === null) return "—";
  return new Intl.NumberFormat("pt-BR", {
    style: "percent",
    maximumFractionDigits: 1,
    signDisplay: "exceptZero",
  }).format(change);
}

function formatShare(partCents: number, totalCents: number): string {
  if (totalCents <= 0) return "—";
  return new Intl.NumberFormat("pt-BR", {
    style: "percent",
    maximumFractionDigits: 1,
  }).format(partCents / totalCents);
}

export default async function FinanceiroAnalisePage({
  params,
  searchParams,
}: {
  params: Promise<{ org: string }>;
  searchParams: Promise<Search>;
}) {
  await connection();
  const { org: slug } = await params;
  const period = firstParam((await searchParams).period);
  const data = await loadReceivableAnalytics(slug, period);

  const receivedTotalCents = data.months.reduce((sum, month) => sum + month.receivedCents, 0);
  const expectedTotalCents = data.months.reduce((sum, month) => sum + month.expectedCents, 0);
  const pendingTotalCents = data.months.reduce((sum, month) => sum + month.pendingCents, 0);
  const overdueTotalCents = data.months.reduce((sum, month) => sum + month.overdueCents, 0);

  const currentMonth = monthKeyFromInstant(new Date());
  const currentIndex = data.months.findIndex((month) => month.month === currentMonth);
  const currentBucket = currentIndex >= 0 ? data.months[currentIndex] : undefined;
  const previousBucket = currentIndex > 0 ? data.months[currentIndex - 1] : undefined;
  const monthChange =
    currentBucket && previousBucket
      ? monthOverMonthChange(currentBucket.receivedCents, previousBucket.receivedCents)
      : null;

  const comparison = data.months.map((month) => ({
    month: month.month,
    monthLabel: formatMonthKey(month.month),
    received: month.receivedCents / 100,
    expected: month.expectedCents / 100,
  }));
  const cumulative = data.cumulative.map((point) => ({
    month: point.month,
    monthLabel: formatMonthKey(point.month),
    cumulative: point.cumulativeCents / 100,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Análise financeira</h1>
          <p className="text-sm text-muted-foreground">
            Recebido usa o mês de pagamento (paidAt) no calendário de America/Bahia. Previsto usa o
            mês de vencimento. Parcelas canceladas não entram no previsto.
          </p>
        </div>
        <Button size="sm" nativeButton={false} render={<Link href={`/app/${slug}/financeiro`} />}>
          Voltar ao financeiro
        </Button>
      </div>

      <form
        method="get"
        action={`/app/${slug}/financeiro/analise`}
        className="flex flex-wrap items-end gap-2"
      >
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Período</span>
          <select
            name="period"
            defaultValue={data.period}
            className="h-9 rounded-md border bg-background px-3 text-sm"
          >
            {PERIOD_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" size="sm">
          Aplicar
        </Button>
      </form>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Recebido no período
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{formatBRL(receivedTotalCents)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Previsto no período
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{formatBRL(expectedTotalCents)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Pendente no período
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{formatBRL(pendingTotalCents)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Em atraso no período
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{formatBRL(overdueTotalCents)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Recebido vs. mês anterior
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{formatSignedPercent(monthChange)}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {currentBucket
                ? `Mês atual na Bahia: ${formatMonthKey(currentBucket.month)}`
                : "Mês atual fora do período"}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recebido vs. previsto</CardTitle>
          </CardHeader>
          <CardContent>
            <MonthlyComparisonChart data={comparison} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Recebido acumulado</CardTitle>
          </CardHeader>
          <CardContent>
            <CumulativeReceivedChart data={cumulative} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Por mês</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Mês</TableHead>
                  <TableHead className="text-right">Recebido</TableHead>
                  <TableHead className="text-right">Previsto</TableHead>
                  <TableHead className="text-right">Pendente</TableHead>
                  <TableHead className="text-right">Em atraso</TableHead>
                  <TableHead className="text-right">Cancelado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.months.map((month) => (
                  <TableRow key={month.month}>
                    <TableCell>{formatMonthKey(month.month)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatBRL(month.receivedCents)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatBRL(month.expectedCents)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatBRL(month.pendingCents)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatBRL(month.overdueCents)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatBRL(month.cancelledCents)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recebido por cliente</CardTitle>
          </CardHeader>
          <CardContent>
            {data.byClient.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum recebimento no período.</p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Cliente</TableHead>
                      <TableHead className="text-right">Recebido</TableHead>
                      <TableHead className="text-right">Participação</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.byClient.map((item) => (
                      <TableRow key={item.clientId}>
                        <TableCell>
                          <Link
                            href={`/app/${slug}/clients/${item.clientId}`}
                            className="underline-offset-4 hover:underline"
                          >
                            {item.clientName}
                          </Link>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatBRL(item.receivedCents)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatShare(item.receivedCents, receivedTotalCents)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recebido por forma de pagamento</CardTitle>
          </CardHeader>
          <CardContent>
            {data.byPaymentMethod.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum recebimento no período.</p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Forma de pagamento</TableHead>
                      <TableHead className="text-right">Recebido</TableHead>
                      <TableHead className="text-right">Participação</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.byPaymentMethod.map((item) => (
                      <TableRow key={item.paymentMethod ?? "none"}>
                        <TableCell>
                          {item.paymentMethod
                            ? PAYMENT_METHOD_LABELS[item.paymentMethod]
                            : "Não informado"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatBRL(item.receivedCents)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatShare(item.receivedCents, receivedTotalCents)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
