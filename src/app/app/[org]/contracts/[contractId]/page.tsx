import Link from "next/link";
import { connection } from "next/server";
import { Badge } from "@/components/ui/badge";
import { getContract, type ContractRow } from "@/lib/contracts";
import { formatBahiaDateTime } from "@/lib/dates";
import { listReceivablesForPage } from "@/lib/finance";
import { formatBRL } from "@/lib/money";
import { getQuote } from "@/lib/quotes";
import { ReceivablesSection } from "../../financeiro/receivables-section";
import { ContractActions } from "../contract-actions";
import { ContractPdfButton } from "../contract-pdf-button";
import { CONTRACT_STATUS_LABELS, contractStatusVariant, formatDateOnly } from "../format";

export const instant = false;

function daysLabel(value: number, singular: string, plural: string) {
  return value === 1 ? `1 ${singular}` : `${value} ${plural}`;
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

function Totals({ contract }: { contract: ContractRow }) {
  const itemsSubtotal = contract.subtotalCents - contract.travelCents;
  const showDiscount = contract.applyCashDiscount && contract.discountCents > 0;
  return (
    <dl className="space-y-1 text-sm">
      {contract.travelCents > 0 && (
        <>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Subtotal dos itens</dt>
            <dd>{formatBRL(itemsSubtotal)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Deslocamento</dt>
            <dd>{formatBRL(contract.travelCents)}</dd>
          </div>
        </>
      )}
      <div className="flex justify-between gap-4">
        <dt className="text-muted-foreground">Subtotal</dt>
        <dd>{formatBRL(contract.subtotalCents)}</dd>
      </div>
      {showDiscount && (
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">
            Desconto à vista
            {contract.cashDiscountPercent !== null ? ` (${contract.cashDiscountPercent}%)` : ""}
          </dt>
          <dd>− {formatBRL(contract.discountCents)}</dd>
        </div>
      )}
      <div className="flex justify-between gap-4 font-medium">
        <dt>Total</dt>
        <dd>{formatBRL(contract.totalCents)}</dd>
      </div>
      {contract.reservationCents !== null && (
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">
            Reserva
            {contract.reservationPercent !== null ? ` (${contract.reservationPercent}%)` : ""}
          </dt>
          <dd>{formatBRL(contract.reservationCents)}</dd>
        </div>
      )}
    </dl>
  );
}

function CommercialSnapshot({ contract }: { contract: ContractRow }) {
  const rows: { label: string; value: string }[] = [];
  if (contract.reservationPercent !== null) {
    rows.push({ label: "Reserva", value: `${contract.reservationPercent}%` });
  }
  if (contract.cashDiscountPercent !== null) {
    rows.push({
      label: "Desconto à vista",
      value: contract.applyCashDiscount
        ? `${contract.cashDiscountPercent}% (aplicado)`
        : `${contract.cashDiscountPercent}% (não aplicado)`,
    });
  }
  if (contract.storiesDeliveryDays !== null) {
    rows.push({ label: "Stories", value: daysLabel(contract.storiesDeliveryDays, "dia", "dias") });
  }
  if (contract.galleryDeliveryDays !== null) {
    rows.push({ label: "Galeria", value: daysLabel(contract.galleryDeliveryDays, "dia", "dias") });
  }
  if (contract.alignmentDaysBefore !== null) {
    rows.push({ label: "Alinhamento", value: daysLabel(contract.alignmentDaysBefore, "dia antes", "dias antes") });
  }

  if (rows.length === 0 && !contract.commercialNotes) return null;

  return (
    <Section title="Condições comerciais (cópia do orçamento)">
      {rows.length > 0 && (
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          {rows.map((row) => (
            <Field key={row.label} label={row.label}>
              {row.value}
            </Field>
          ))}
        </dl>
      )}
      {contract.commercialNotes && <p className="whitespace-pre-line text-sm">{contract.commercialNotes}</p>}
    </Section>
  );
}

export default async function ContractDetailPage({
  params,
}: {
  params: Promise<{ org: string; contractId: string }>;
}) {
  await connection();
  const { org: slug, contractId } = await params;
  const { contract, clauses } = await getContract(slug, contractId);
  const [{ quote }, receivables] = await Promise.all([
    getQuote(slug, contract.quoteId),
    listReceivablesForPage(slug, { contractId: contract.id }),
  ]);
  const archived = contract.archivedAt !== null;
  const listHref = archived ? `/app/${slug}/contracts?status=archived` : `/app/${slug}/contracts`;

  const statusTimes: { label: string; at: Date }[] = [];
  if (contract.sentAt) statusTimes.push({ label: "Enviado em", at: contract.sentAt });
  if (contract.signedAt) statusTimes.push({ label: "Assinado em", at: contract.signedAt });
  if (contract.cancelledAt) statusTimes.push({ label: "Cancelado em", at: contract.cancelledAt });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href={listHref} className="text-sm text-muted-foreground hover:text-foreground">
        ← Voltar para contratos
      </Link>

      <div className="space-y-2">
        <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold">
          Contrato nº {contract.number}
          <Badge variant={contractStatusVariant(contract.status)}>{CONTRACT_STATUS_LABELS[contract.status]}</Badge>
          {archived && <Badge variant="outline">Arquivado</Badge>}
        </h1>
        <p className="text-lg">{contract.title ?? "Sem título"}</p>
        <p className="text-sm text-muted-foreground">
          Cliente:{" "}
          <Link href={`/app/${slug}/clients/${contract.clientId}`} className="underline underline-offset-4">
            {contract.clientNameSnapshot}
          </Link>
          {" · "}Em nome de {contract.orgNameSnapshot}
        </p>
        <p className="text-sm text-muted-foreground">
          Orçamento de origem:{" "}
          <Link href={`/app/${slug}/quotes/${contract.quoteId}`} className="underline underline-offset-4">
            nº {quote.number}
          </Link>
        </p>
      </div>

      {contract.status === "signed" && (
        <p className="rounded-md border border-dashed p-3 text-sm">
          <span className="font-medium">Assinatura registrada internamente.</span> Alguém da equipe marcou este
          contrato como assinado aqui no sistema. Não é uma assinatura eletrônica.
        </p>
      )}

      <ContractActions
        slug={slug}
        contractId={contract.id}
        status={contract.status}
        archived={archived}
        label={`Nº ${contract.number}`}
      >
        <ContractPdfButton slug={slug} contractId={contract.id} />
      </ContractActions>

      <Section title="Dados">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <Field label="Data do evento">{formatDateOnly(contract.eventDate)}</Field>
          <Field label="Orçamento válido até">{formatDateOnly(contract.validUntil)}</Field>
          {contract.notes ? (
            <Field label="Notas">
              <span className="whitespace-pre-line">{contract.notes}</span>
            </Field>
          ) : null}
        </dl>
      </Section>

      <Section title="Valores">
        <Totals contract={contract} />
        <p className="text-xs text-muted-foreground">
          Estes valores foram copiados do orçamento quando o contrato foi criado. Eles não mudam se o orçamento, o
          catálogo ou as condições comerciais forem alterados depois.
        </p>
      </Section>

      <CommercialSnapshot contract={contract} />

      <ReceivablesSection
        slug={slug}
        items={receivables}
        emptyMessage={
          contract.status !== "signed" && contract.status !== "cancelled"
            ? "As parcelas são geradas quando o contrato é marcado como assinado."
            : "Nenhuma parcela neste contrato."
        }
        financeHref={`/app/${slug}/financeiro?contractId=${contract.id}`}
        showClient={true}
        showContract={false}
      />

      <Section title="Cláusulas">
        {clauses.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Este contrato não tem cláusulas.
            {contract.status === "draft"
              ? " Use Editar para adicionar, ou cadastre um modelo de contrato para os próximos."
              : ""}
          </p>
        ) : (
          <ol className="space-y-5">
            {clauses.map((clause, index) => (
              <li key={clause.id} className="space-y-1">
                <h3 className="text-sm font-semibold">
                  {index + 1}. {clause.title}
                </h3>
                <p className="whitespace-pre-line text-sm">{clause.body}</p>
              </li>
            ))}
          </ol>
        )}
      </Section>

      <p className="text-xs text-muted-foreground">
        Criado em {formatBahiaDateTime(contract.createdAt)}
        {` · Atualizado em ${formatBahiaDateTime(contract.updatedAt)}`}
        {statusTimes.map((row) => ` · ${row.label} ${formatBahiaDateTime(row.at)}`).join("")}
        {contract.archivedAt ? ` · Arquivado em ${formatBahiaDateTime(contract.archivedAt)}` : ""}{" "}
        (horário de Brasília/Bahia)
      </p>
    </div>
  );
}
