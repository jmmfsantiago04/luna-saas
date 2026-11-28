import Link from "next/link";
import { connection } from "next/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatBRL } from "@/lib/money";
import { getQuote, getQuoteFormOptions, type QuoteItemRow, type QuoteRow } from "@/lib/quotes";
import { updateQuoteAction, type QuoteFormValues } from "../../actions";
import { QUOTE_STATUS_LABELS, quoteStatusVariant } from "../../format";
import { QuoteForm } from "../../quote-form";

export const instant = false;

function centsToInput(cents: number | null): string {
  if (cents === null) return "";
  return formatBRL(cents)
    .replace(/^R\$\s*/u, "")
    .replace(/[\u00a0\u202f]/g, " ")
    .trim();
}

function toFormValues(quote: QuoteRow, items: QuoteItemRow[]): QuoteFormValues {
  return {
    clientId: quote.clientId,
    title: quote.title ?? "",
    eventDate: quote.eventDate ?? "",
    validUntil: quote.validUntil ?? "",
    notes: quote.notes ?? "",
    travel: quote.travelCents > 0 ? centsToInput(quote.travelCents) : "",
    applyCashDiscount: quote.applyCashDiscount ? "on" : "",
    items: items.map((item) => ({
      serviceId: item.serviceId ?? "",
      name: item.name,
      description: item.description ?? "",
      durationHours: item.durationMinutes !== null ? String(Math.round(item.durationMinutes / 60)) : "",
      quantity: String(item.quantity),
      unitPrice: centsToInput(item.unitPriceCents),
      extraHours: String(item.extraHours),
      extraHourPrice: centsToInput(item.extraHourPriceCents),
      plusTravel: item.plusTravel ? "on" : "",
      deliverables: item.deliverables.join("\n"),
    })),
  };
}

export default async function EditQuotePage({
  params,
}: {
  params: Promise<{ org: string; quoteId: string }>;
}) {
  await connection();
  const { org: slug, quoteId } = await params;
  const { quote, items } = await getQuote(slug, quoteId);
  const archived = quote.archivedAt !== null;
  const listHref = archived ? `/app/${slug}/quotes?status=archived` : `/app/${slug}/quotes`;

  if (quote.status !== "draft") {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <Link href={listHref} className="text-sm text-muted-foreground hover:text-foreground">
            ← Voltar para orçamentos
          </Link>
          <h1 className="mt-2 flex flex-wrap items-center gap-2 text-2xl font-semibold">
            Orçamento nº {quote.number}
            <Badge variant={quoteStatusVariant(quote.status)}>{QUOTE_STATUS_LABELS[quote.status]}</Badge>
          </h1>
        </div>
        <div className="space-y-3 rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
          <p>Só é possível editar um orçamento em rascunho.</p>
          <Button variant="outline" nativeButton={false} render={<Link href={listHref} />}>
            Voltar para a lista
          </Button>
        </div>
      </div>
    );
  }

  const options = await getQuoteFormOptions(slug, quote.clientId);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link href={listHref} className="text-sm text-muted-foreground hover:text-foreground">
          ← Voltar para orçamentos
        </Link>
        <h1 className="mt-2 flex flex-wrap items-center gap-2 text-2xl font-semibold">
          Editar orçamento nº {quote.number}
          <Badge variant={quoteStatusVariant(quote.status)}>{QUOTE_STATUS_LABELS[quote.status]}</Badge>
        </h1>
        <p className="text-sm text-muted-foreground">O número é gerado automaticamente e não pode ser alterado.</p>
      </div>
      <QuoteForm
        action={updateQuoteAction.bind(null, slug, quote.id)}
        options={options}
        initial={toFormValues(quote, items)}
        cancelHref={listHref}
        clientsHref={`/app/${slug}/clients`}
      />
    </div>
  );
}
