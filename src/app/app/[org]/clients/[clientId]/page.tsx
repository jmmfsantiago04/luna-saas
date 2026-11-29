import Link from "next/link";
import { connection } from "next/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getClient } from "@/lib/clients";
import { getOpenContractsByQuoteIds, listContractsForClient } from "@/lib/contracts";
import { formatBRL } from "@/lib/money";
import { listReceivablesForPage } from "@/lib/finance";
import { listQuotesForClient } from "@/lib/quotes";
import { ReceivablesSection } from "../../financeiro/receivables-section";
import {
  CONTRACT_STATUS_LABELS,
  contractStatusVariant,
} from "../../contracts/format";
import {
  QUOTE_STATUS_LABELS,
  quoteStatusVariant,
} from "../../quotes/format";
import { QuoteContractRef } from "../../quotes/quote-contract-ref";
import { WhatsAppButton } from "@/components/whatsapp-button";
import { requireOrg } from "@/lib/auth/org";
import { listClientInteractions } from "@/lib/clients/interactions";
import { formatBahiaDateTime } from "@/lib/dates";
import { ArchiveButton } from "./archive-button";
import { InteractionDialog } from "./interaction-dialog";
import { InteractionTimeline } from "./interaction-timeline";

export const instant = false;

const TYPE_LABEL = { person: "Pessoa", company: "Empresa" } as const;
function dash(value: string | null) {
  return value && value.trim() ? value : "—";
}

/** "1990-05-20" -> "20/05/1990" sem passar por Date (evita erro de fuso). */
function formatDateOnly(value: string | null) {
  if (!value) return "—";
  const [y, m, d] = value.split("-");
  return `${d}/${m}/${y}`;
}

function instagramUrl(handle: string) {
  return `https://instagram.com/${handle.replace(/^@/, "").trim()}`;
}

function websiteUrl(site: string) {
  return /^https?:\/\//i.test(site) ? site : `https://${site}`;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-lg border p-5">
      <h2 className="text-sm font-semibold uppercase text-muted-foreground">{title}</h2>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">{children}</dl>
    </section>
  );
}

function Item({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 break-words">{children}</dd>
    </div>
  );
}

export default async function ClientDetailPage({
  params,
}: {
  params: Promise<{ org: string; clientId: string }>;
}) {
  await connection();
  const { org: slug, clientId } = await params;
  const { org } = await requireOrg(slug);
  // getClient confere id do cliente + org da sessão; outra org => 404.
  const client = await getClient(slug, clientId);
  const [interactions, quotes, contracts, receivables] = await Promise.all([
    listClientInteractions(org.id, client.id),
    listQuotesForClient(slug, client.id),
    listContractsForClient(slug, client.id),
    listReceivablesForPage(slug, { clientId: client.id }),
  ]);
  const openContracts = await getOpenContractsByQuoteIds(
    slug,
    quotes.map((quote) => quote.id),
  );
  const archived = client.archivedAt !== null;
  const address = [client.addressStreet, client.addressCity, client.addressState, client.addressZip]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        href={`/app/${slug}/clients${archived ? "?status=archived" : ""}`}
        className="text-sm text-muted-foreground hover:text-foreground"
      >
        ← Voltar para clientes
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold">{client.name}</h1>
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">{TYPE_LABEL[client.type]}</Badge>
            {archived && <Badge variant="outline">Arquivado</Badge>}
            {client.tags.map((tag) => (
              <Badge key={tag} variant="outline">
                {tag}
              </Badge>
            ))}
          </div>
        </div>
        <div className="flex gap-2">
          {!archived && (
            <Button nativeButton={false} render={<Link href={`/app/${slug}/clients/${client.id}/edit`} />}>
              Editar ficha
            </Button>
          )}
          <ArchiveButton slug={slug} clientId={client.id} name={client.name} archived={archived} />
        </div>
      </div>

      <Section title="Contato">
        <Item label="Email">
          {client.email ? (
            <a href={`mailto:${client.email}`} className="underline underline-offset-4">
              {client.email}
            </a>
          ) : (
            "—"
          )}
        </Item>
        <Item label="Telefone">
          {client.phone ? (
            <span className="inline-flex flex-wrap items-center gap-2">
              <a href={`tel:${client.phone}`} className="underline underline-offset-4">
                {client.phone}
              </a>
              <WhatsAppButton phone={client.phone} name={client.name} />
            </span>
          ) : (
            "—"
          )}
        </Item>
        <Item label="Pessoa de referência">{dash(client.contact)}</Item>
        <Item label="Origem">{dash(client.sourceName)}</Item>
        <Item label="Categoria">{dash(client.categoryName)}</Item>
      </Section>

      <Section title="Documentos e datas">
        <Item label="CPF ou CNPJ">{dash(client.document)}</Item>
        <Item label="Aniversário">{formatDateOnly(client.birthDate)}</Item>
      </Section>

      <Section title="Endereço">
        <Item label="Endereço" wide>
          {address || "—"}
        </Item>
      </Section>

      <Section title="Redes">
        <Item label="Instagram">
          {client.instagram ? (
            <a href={instagramUrl(client.instagram)} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
              {client.instagram}
            </a>
          ) : (
            "—"
          )}
        </Item>
        <Item label="Site">
          {client.website ? (
            <a href={websiteUrl(client.website)} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
              {client.website}
            </a>
          ) : (
            "—"
          )}
        </Item>
      </Section>

      <Section title="Observações">
        <Item label="Notas" wide>
          <span className="whitespace-pre-line">{dash(client.notes)}</span>
        </Item>
      </Section>


      <section className="space-y-4 rounded-lg border p-5">
        <h2 className="text-sm font-semibold uppercase text-muted-foreground">Orçamentos</h2>
        {quotes.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum orçamento para este cliente.</p>
        ) : (
          <ul className="divide-y text-sm">
            {quotes.map((quote) => (
              <li key={quote.id} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                <Link
                  href={`/app/${slug}/quotes/${quote.id}`}
                  className="underline-offset-4 hover:underline"
                >
                  Nº {quote.number} · {quote.title ?? "Sem título"}
                </Link>
                <span className="flex flex-wrap items-center gap-2">
                  <Badge variant={quoteStatusVariant(quote.status)}>{QUOTE_STATUS_LABELS[quote.status]}</Badge>
                  <QuoteContractRef slug={slug} status={quote.status} contract={openContracts[quote.id]} />
                  {quote.archivedAt !== null && <Badge variant="outline">Arquivado</Badge>}
                  <span className="text-muted-foreground">{formatBRL(quote.totalCents)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-4 rounded-lg border p-5">
        <h2 className="text-sm font-semibold uppercase text-muted-foreground">Contratos</h2>
        {contracts.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum contrato para este cliente.</p>
        ) : (
          <ul className="divide-y text-sm">
            {contracts.map((contract) => (
              <li
                key={contract.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
              >
                <Link
                  href={`/app/${slug}/contracts/${contract.id}`}
                  className="underline-offset-4 hover:underline"
                >
                  Nº {contract.number} · {contract.title ?? "Sem título"}
                </Link>
                <span className="flex flex-wrap items-center gap-2">
                  <Badge variant={contractStatusVariant(contract.status)}>
                    {CONTRACT_STATUS_LABELS[contract.status]}
                  </Badge>
                  {contract.archivedAt !== null && <Badge variant="outline">Arquivado</Badge>}
                  <span className="text-muted-foreground">{formatBRL(contract.totalCents)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ReceivablesSection
        slug={slug}
        items={receivables}
        emptyMessage="Nenhuma parcela para este cliente."
        financeHref={`/app/${slug}/financeiro?clientId=${client.id}`}
        showClient={false}
        showContract={true}
      />

      <section className="space-y-4 rounded-lg border p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold uppercase text-muted-foreground">Histórico</h2>
          {archived ? (
            <p className="text-sm text-muted-foreground">
              Não é possível registrar interações em um cliente arquivado.
            </p>
          ) : (
            <InteractionDialog slug={slug} clientId={client.id} />
          )}
        </div>
        <InteractionTimeline items={interactions} />
      </section>

      <p className="text-xs text-muted-foreground">
        Criado em {formatBahiaDateTime(client.createdAt)} · Atualizado em {formatBahiaDateTime(client.updatedAt)}
        {client.archivedAt && ` · Arquivado em ${formatBahiaDateTime(client.archivedAt)}`} (horário de Brasília/Bahia)
      </p>
    </div>
  );
}
