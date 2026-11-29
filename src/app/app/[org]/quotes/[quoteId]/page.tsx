import Link from "next/link";
import { connection } from "next/server";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getClient } from "@/lib/clients";
import { getContractForQuote } from "@/lib/contracts";
import { formatBahiaDateTime } from "@/lib/dates";
import { listReceivablesForPage } from "@/lib/finance";
import { formatBRL } from "@/lib/money";
import { getQuote, type QuoteItemRow, type QuoteRow } from "@/lib/quotes";
import { ReceivablesSection } from "../../financeiro/receivables-section";
import {
  CONTRACT_STATUS_LABELS,
  contractStatusVariant,
} from "../../contracts/format";
import {
  QUOTE_STATUS_LABELS,
  formatDateOnly,
  quoteStatusVariant,
} from "../format";
import { GenerateContractButton } from "../generate-contract-button";
import { QuoteActions } from "../quote-actions";
import { QuotePdfButton } from "../quote-pdf-button";

export const instant = false;

function daysLabel(value: number, singular: string, plural: string) {
  return value === 1 ? `1 ${singular}` : `${value} ${plural}`;
}

function hoursLabel(minutes: number) {
  const hours = minutes / 60;
  const value = Number.isInteger(hours) ? String(hours) : hours.toFixed(1).replace(".", ",");
  return value === "1" ? "1 hora" : `${value} horas`;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 break-words">{children}</dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-lg border p-5">
      <h2 className="text-sm font-semibold uppercase text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

function ItemDeliverables({ item }: { item: QuoteItemRow }) {
  if (item.deliverables.length === 0) return null;
  return (
    <ul className="mt-2 list-inside list-disc text-xs text-muted-foreground">
      {item.deliverables.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}

function Totals({ quote }: { quote: QuoteRow }) {
  const itemsSubtotal = quote.subtotalCents - quote.travelCents;
  const showDiscount = quote.applyCashDiscount && quote.discountCents > 0;
  return (
    <dl className="space-y-1 text-sm">
      {quote.travelCents > 0 && (
        <>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Subtotal dos itens</dt>
            <dd>{formatBRL(itemsSubtotal)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Deslocamento</dt>
            <dd>{formatBRL(quote.travelCents)}</dd>
          </div>
        </>
      )}
      <div className="flex justify-between gap-4">
        <dt className="text-muted-foreground">Subtotal</dt>
        <dd>{formatBRL(quote.subtotalCents)}</dd>
      </div>
      {showDiscount && (
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">
            Desconto à vista
            {quote.cashDiscountPercent !== null ? ` (${quote.cashDiscountPercent}%)` : ""}
          </dt>
          <dd>− {formatBRL(quote.discountCents)}</dd>
        </div>
      )}
      <div className="flex justify-between gap-4 font-medium">
        <dt>Total</dt>
        <dd>{formatBRL(quote.totalCents)}</dd>
      </div>
      {quote.reservationCents !== null && (
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">
            Reserva
            {quote.reservationPercent !== null ? ` (${quote.reservationPercent}%)` : ""}
          </dt>
          <dd>{formatBRL(quote.reservationCents)}</dd>
        </div>
      )}
    </dl>
  );
}

function CommercialSnapshot({ quote }: { quote: QuoteRow }) {
  const rows: { label: string; value: string }[] = [];
  if (quote.reservationPercent !== null) {
    rows.push({ label: "Reserva", value: `${quote.reservationPercent}%` });
  }
  if (quote.cashDiscountPercent !== null) {
    rows.push({
      label: "Desconto à vista",
      value: quote.applyCashDiscount
        ? `${quote.cashDiscountPercent}% (aplicado)`
        : `${quote.cashDiscountPercent}% (não aplicado)`,
    });
  }
  if (quote.storiesDeliveryDays !== null) {
    rows.push({
      label: "Stories",
      value: daysLabel(quote.storiesDeliveryDays, "dia", "dias"),
    });
  }
  if (quote.galleryDeliveryDays !== null) {
    rows.push({
      label: "Galeria",
      value: daysLabel(quote.galleryDeliveryDays, "dia", "dias"),
    });
  }
  if (quote.alignmentDaysBefore !== null) {
    rows.push({
      label: "Alinhamento",
      value: daysLabel(quote.alignmentDaysBefore, "dia antes", "dias antes"),
    });
  }

  if (rows.length === 0 && !quote.commercialNotes) return null;

  return (
    <Section title="Condições comerciais (cópia no orçamento)">
      {rows.length > 0 && (
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          {rows.map((row) => (
            <Field key={row.label} label={row.label}>
              {row.value}
            </Field>
          ))}
        </dl>
      )}
      {quote.commercialNotes && (
        <p className="whitespace-pre-line text-sm">{quote.commercialNotes}</p>
      )}
    </Section>
  );
}

export default async function QuoteDetailPage({
  params,
}: {
  params: Promise<{ org: string; quoteId: string }>;
}) {
  await connection();
  const { org: slug, quoteId } = await params;
  const { quote, items } = await getQuote(slug, quoteId);
  const [client, openContract, receivables] = await Promise.all([
    getClient(slug, quote.clientId),
    quote.status === "accepted" ? getContractForQuote(slug, quote.id) : Promise.resolve(null),
    listReceivablesForPage(slug, { quoteId: quote.id }),
  ]);
  const archived = quote.archivedAt !== null;
  const listHref = archived ? `/app/${slug}/quotes?status=archived` : `/app/${slug}/quotes`;

  const statusTimes: { label: string; at: Date }[] = [];
  if (quote.sentAt) statusTimes.push({ label: "Enviado em", at: quote.sentAt });
  if (quote.acceptedAt) statusTimes.push({ label: "Aceito em", at: quote.acceptedAt });
  if (quote.rejectedAt) statusTimes.push({ label: "Recusado em", at: quote.rejectedAt });
  if (quote.expiredAt) statusTimes.push({ label: "Expirado em", at: quote.expiredAt });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href={listHref} className="text-sm text-muted-foreground hover:text-foreground">
        ← Voltar para orçamentos
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold">
            Orçamento nº {quote.number}
            <Badge variant={quoteStatusVariant(quote.status)}>{QUOTE_STATUS_LABELS[quote.status]}</Badge>
            {archived && <Badge variant="outline">Arquivado</Badge>}
          </h1>
          <p className="text-lg">{quote.title ?? "Sem título"}</p>
          <p className="text-sm text-muted-foreground">Em nome de {quote.orgNameSnapshot}</p>
        </div>
      </div>

      {quote.status === "accepted" && (
        <div className="rounded-md border border-dashed p-3 text-sm">
          {openContract ? (
            <p className="flex flex-wrap items-center gap-2">
              <Link
                href={`/app/${slug}/contracts/${openContract.id}`}
                className="font-medium underline underline-offset-4"
              >
                Contrato nº {openContract.number}
              </Link>
              <Badge variant={contractStatusVariant(openContract.status)}>
                {CONTRACT_STATUS_LABELS[openContract.status]}
              </Badge>
            </p>
          ) : (
            <div className="space-y-2">
              <p>Este orçamento aceito ainda não tem contrato.</p>
              <GenerateContractButton slug={slug} quoteId={quote.id} />
            </div>
          )}
        </div>
      )}

      <QuoteActions
        slug={slug}
        quoteId={quote.id}
        status={quote.status}
        archived={archived}
        label={`Nº ${quote.number}`}
      >
        <QuotePdfButton slug={slug} quoteId={quote.id} />
      </QuoteActions>

      <Section title="Dados">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <Field label="Cliente">
            <Link href={`/app/${slug}/clients/${client.id}`} className="underline underline-offset-4">
              {client.name}
            </Link>
            {client.archivedAt !== null && <span className="ml-2 text-muted-foreground">(arquivado)</span>}
          </Field>
          <Field label="Data do evento">{formatDateOnly(quote.eventDate)}</Field>
          <Field label="Válido até">{formatDateOnly(quote.validUntil)}</Field>
          {quote.notes ? (
            <Field label="Notas">
              <span className="whitespace-pre-line">{quote.notes}</span>
            </Field>
          ) : null}
        </dl>
      </Section>

      <Section title="Itens">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead>Qtd.</TableHead>
                <TableHead>Preço unitário</TableHead>
                <TableHead>Horas extras</TableHead>
                <TableHead>Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <p className="font-medium">{item.name}</p>
                    {item.description ? (
                      <p className="whitespace-pre-line text-xs text-muted-foreground">{item.description}</p>
                    ) : null}
                    {item.durationMinutes !== null ? (
                      <p className="text-xs text-muted-foreground">{hoursLabel(item.durationMinutes)}</p>
                    ) : null}
                    {item.plusTravel ? (
                      <Badge variant="secondary" className="mt-1">
                        + deslocamento
                      </Badge>
                    ) : null}
                    <ItemDeliverables item={item} />
                  </TableCell>
                  <TableCell>{item.quantity}</TableCell>
                  <TableCell>{formatBRL(item.unitPriceCents)}</TableCell>
                  <TableCell>
                    {item.extraHours > 0
                      ? `${item.extraHours} × ${item.extraHourPriceCents !== null ? formatBRL(item.extraHourPriceCents) : "—"}`
                      : "—"}
                  </TableCell>
                  <TableCell>{formatBRL(item.lineTotalCents)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Section>

      <Section title="Valores">
        <Totals quote={quote} />
        <p className="text-xs text-muted-foreground">
          Estes são os valores gravados no orçamento. Eles não mudam se o catálogo ou as condições comerciais
          forem alterados depois.
        </p>
      </Section>

      <CommercialSnapshot quote={quote} />

      <ReceivablesSection
        slug={slug}
        items={receivables}
        emptyMessage="As parcelas deste orçamento aparecem quando o contrato correspondente é marcado como assinado."
        financeHref={`/app/${slug}/financeiro?quoteId=${quote.id}`}
        showClient={true}
        showContract={true}
      />

      <p className="text-xs text-muted-foreground">
        Criado em {formatBahiaDateTime(quote.createdAt)}
        {` · Atualizado em ${formatBahiaDateTime(quote.updatedAt)}`}
        {statusTimes.map((row) => ` · ${row.label} ${formatBahiaDateTime(row.at)}`).join("")}
        {quote.archivedAt ? ` · Arquivado em ${formatBahiaDateTime(quote.archivedAt)}` : ""}{" "}
        (horário de Brasília/Bahia)
      </p>
    </div>
  );
}
