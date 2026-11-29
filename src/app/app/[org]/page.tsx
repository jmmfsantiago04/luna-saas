import Link from "next/link";
import { connection } from "next/server";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireOrg } from "@/lib/auth/org";
import { summarizeReceivables } from "@/lib/finance";
import { formatBRL } from "@/lib/money";

export const instant = false;

export default async function OrgHome({ params }: { params: Promise<{ org: string }> }) {
  await connection();
  const { org: slug } = await params;
  const { org } = await requireOrg(slug);
  const totals = await summarizeReceivables(slug);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Bem-vinda, {org.name}</h1>
          <p className="text-sm text-muted-foreground">Resumo das parcelas desta organização.</p>
        </div>
        <Button size="sm" nativeButton={false} render={<Link href={`/app/${slug}/financeiro`} />}>
          Ver financeiro
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Link href={`/app/${slug}/financeiro?status=pending`} className="block">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-muted-foreground">Pendente</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold">{formatBRL(totals.pendingCents)}</p>
            </CardContent>
          </Card>
        </Link>
        <Link href={`/app/${slug}/financeiro?overdue=1`} className="block">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-muted-foreground">Em atraso</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold">{formatBRL(totals.overdueCents)}</p>
            </CardContent>
          </Card>
        </Link>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">Recebido neste mês</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{formatBRL(totals.receivedThisMonthCents)}</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
