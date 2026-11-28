import { formatDateOnly, QUOTE_STATUS_LABELS, type QuoteStatusValue } from "@/app/app/[org]/quotes/format";
import { CONTRACT_STATUS_LABELS, type ContractStatusValue } from "@/app/app/[org]/contracts/format";
import { formatPdfDateTime } from "@/lib/pdf/datetime";
import { formatBRL } from "@/lib/money";
import { buildPdfFilename } from "@/lib/pdf/filename";

export const SIGNED_INTERNAL_LINE_PREFIX = "Assinatura registrada internamente em ";
export const SIGNED_NOT_ELECTRONIC_NOTICE =
  "Esta marcação foi feita internamente pela equipe. Não é uma assinatura eletrônica.";

/**
 * Structural subsets of the DB rows so unit tests do not import server-only modules.
 */
export type QuotePdfQuoteInput = {
  number: number;
  status: QuoteStatusValue;
  title: string | null;
  eventDate: string | null;
  validUntil: string | null;
  notes: string | null;
  orgNameSnapshot: string;
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  reservationCents: number | null;
  travelCents: number;
  applyCashDiscount: boolean;
  cashDiscountPercent: number | null;
  reservationPercent: number | null;
  commercialNotes: string | null;
  storiesDeliveryDays: number | null;
  galleryDeliveryDays: number | null;
  alignmentDaysBefore: number | null;
};

export type QuotePdfItemInput = {
  name: string;
  description: string | null;
  durationMinutes: number | null;
  quantity: number;
  unitPriceCents: number;
  extraHours: number;
  extraHourPriceCents: number | null;
  plusTravel: boolean;
  deliverables: string[];
  lineTotalCents: number;
};

/** Live client contact for the quote PDF (the name can change after the quote is saved). */
export type QuotePdfClientInput = {
  name: string;
  email: string | null;
  phone: string | null;
  document: string | null;
  contact: string | null;
  addressStreet: string | null;
  addressCity: string | null;
  addressState: string | null;
  addressZip: string | null;
};

export type ContractPdfContractInput = {
  number: number;
  status: ContractStatusValue;
  title: string | null;
  notes: string | null;
  eventDate: string | null;
  validUntil: string | null;
  orgNameSnapshot: string;
  clientNameSnapshot: string;
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  reservationCents: number | null;
  travelCents: number;
  applyCashDiscount: boolean;
  cashDiscountPercent: number | null;
  reservationPercent: number | null;
  commercialNotes: string | null;
  storiesDeliveryDays: number | null;
  galleryDeliveryDays: number | null;
  alignmentDaysBefore: number | null;
  signedAt: Date | null;
};

export type ContractPdfClauseInput = {
  sortOrder: number;
  title: string;
  body: string;
};

export type PdfClientContact = {
  name: string;
  email: string | null;
  phone: string | null;
  document: string | null;
  contact: string | null;
  address: string | null;
};

export type PdfMoneySummary = {
  itemsSubtotal: string | null;
  travel: string | null;
  travelCents: number;
  subtotal: string;
  discount: string | null;
  discountPercent: number | null;
  discountApplied: boolean;
  total: string;
  reservation: string | null;
  reservationPercent: number | null;
};

export type PdfCommercialTerms = {
  reservationPercent: number | null;
  cashDiscountPercent: number | null;
  cashDiscountApplied: boolean;
  storiesDeliveryDays: number | null;
  galleryDeliveryDays: number | null;
  alignmentDaysBefore: number | null;
  notes: string | null;
};

export type QuotePdfItemModel = {
  name: string;
  description: string | null;
  durationMinutes: number | null;
  quantity: number;
  unitPrice: string;
  extraHours: number;
  extraHourPrice: string | null;
  plusTravel: boolean;
  deliverables: string[];
  lineTotal: string;
};

export type QuotePdfModel = {
  kind: "orcamento";
  filename: string;
  orgName: string;
  number: number;
  title: string | null;
  status: QuoteStatusValue;
  statusLabel: string;
  isDraft: boolean;
  client: PdfClientContact;
  eventDate: string;
  validUntil: string;
  notes: string | null;
  items: QuotePdfItemModel[];
  money: PdfMoneySummary;
  commercial: PdfCommercialTerms;
};

export type ContractPdfClauseModel = {
  number: number;
  title: string;
  body: string;
};

export type ContractPdfModel = {
  kind: "contrato";
  filename: string;
  orgName: string;
  number: number;
  title: string | null;
  status: ContractStatusValue;
  statusLabel: string;
  isDraft: boolean;
  client: PdfClientContact;
  eventDate: string;
  validUntil: string;
  notes: string | null;
  /** Number of the source quote, when it can be resolved in the same org. */
  sourceQuoteNumber: number | null;
  clauses: ContractPdfClauseModel[];
  money: PdfMoneySummary;
  commercial: PdfCommercialTerms;
  /** e.g. "Assinatura registrada internamente em 25/11/2026 15:30." */
  signedLine: string | null;
  /** Present only when signed. Must never say the signature is electronic. */
  signedNotice: string | null;
};

function formatAddress(client: QuotePdfClientInput): string | null {
  const parts = [client.addressStreet, client.addressCity, client.addressState, client.addressZip].filter(
    (part): part is string => !!part && part.trim().length > 0,
  );
  if (parts.length === 0) return null;
  return parts.join(", ");
}

function moneySummary(input: {
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  reservationCents: number | null;
  travelCents: number;
  applyCashDiscount: boolean;
  cashDiscountPercent: number | null;
  reservationPercent: number | null;
}): PdfMoneySummary {
  const showDiscount = input.applyCashDiscount && input.discountCents > 0;
  const showTravel = input.travelCents > 0;
  return {
    itemsSubtotal: showTravel ? formatBRL(input.subtotalCents - input.travelCents) : null,
    travel: showTravel ? formatBRL(input.travelCents) : null,
    travelCents: input.travelCents,
    subtotal: formatBRL(input.subtotalCents),
    discount: showDiscount ? formatBRL(input.discountCents) : null,
    discountPercent: showDiscount ? input.cashDiscountPercent : null,
    discountApplied: showDiscount,
    total: formatBRL(input.totalCents),
    reservation: input.reservationCents !== null ? formatBRL(input.reservationCents) : null,
    reservationPercent: input.reservationCents !== null ? input.reservationPercent : null,
  };
}

function commercialTerms(input: {
  reservationPercent: number | null;
  cashDiscountPercent: number | null;
  applyCashDiscount: boolean;
  commercialNotes: string | null;
  storiesDeliveryDays: number | null;
  galleryDeliveryDays: number | null;
  alignmentDaysBefore: number | null;
}): PdfCommercialTerms {
  return {
    reservationPercent: input.reservationPercent,
    cashDiscountPercent: input.cashDiscountPercent,
    cashDiscountApplied: input.applyCashDiscount,
    storiesDeliveryDays: input.storiesDeliveryDays,
    galleryDeliveryDays: input.galleryDeliveryDays,
    alignmentDaysBefore: input.alignmentDaysBefore,
    notes: input.commercialNotes,
  };
}

function toItemModel(item: QuotePdfItemInput): QuotePdfItemModel {
  return {
    name: item.name,
    description: item.description,
    durationMinutes: item.durationMinutes,
    quantity: item.quantity,
    unitPrice: formatBRL(item.unitPriceCents),
    extraHours: item.extraHours,
    extraHourPrice: item.extraHourPriceCents !== null ? formatBRL(item.extraHourPriceCents) : null,
    plusTravel: item.plusTravel,
    deliverables: item.deliverables,
    lineTotal: formatBRL(item.lineTotalCents),
  };
}

/**
 * Maps a quote and the live client record (plus the quote's snapshotted items)
 * into a PDF view model. Money and dates come from the quote snapshot.
 */
export function toQuotePdfModel(
  quote: QuotePdfQuoteInput,
  client: QuotePdfClientInput,
  items: QuotePdfItemInput[] = [],
): QuotePdfModel {
  return {
    kind: "orcamento",
    filename: buildPdfFilename("orcamento", client.name, quote.number),
    orgName: quote.orgNameSnapshot,
    number: quote.number,
    title: quote.title,
    status: quote.status,
    statusLabel: QUOTE_STATUS_LABELS[quote.status],
    isDraft: quote.status === "draft",
    client: {
      name: client.name,
      email: client.email,
      phone: client.phone,
      document: client.document,
      contact: client.contact,
      address: formatAddress(client),
    },
    eventDate: formatDateOnly(quote.eventDate),
    validUntil: formatDateOnly(quote.validUntil),
    notes: quote.notes,
    items: items.map(toItemModel),
    money: moneySummary(quote),
    commercial: commercialTerms(quote),
  };
}

function signedFields(contract: ContractPdfContractInput): Pick<ContractPdfModel, "signedLine" | "signedNotice"> {
  if (contract.status !== "signed" || !contract.signedAt) {
    return { signedLine: null, signedNotice: null };
  }
  return {
    signedLine: `${SIGNED_INTERNAL_LINE_PREFIX}${formatPdfDateTime(contract.signedAt)}.`,
    signedNotice: SIGNED_NOT_ELECTRONIC_NOTICE,
  };
}

/**
 * Maps a contract and its clauses. The client name comes from clientNameSnapshot,
 * not from the live client record.
 */
export function toContractPdfModel(
  contract: ContractPdfContractInput,
  clauses: ContractPdfClauseInput[],
  sourceQuoteNumber: number | null = null,
): ContractPdfModel {
  const ordered = [...clauses].sort((a, b) => a.sortOrder - b.sortOrder);
  return {
    kind: "contrato",
    filename: buildPdfFilename("contrato", contract.clientNameSnapshot, contract.number),
    orgName: contract.orgNameSnapshot,
    number: contract.number,
    title: contract.title,
    status: contract.status,
    statusLabel: CONTRACT_STATUS_LABELS[contract.status],
    isDraft: contract.status === "draft",
    client: {
      name: contract.clientNameSnapshot,
      email: null,
      phone: null,
      document: null,
      contact: null,
      address: null,
    },
    eventDate: formatDateOnly(contract.eventDate),
    validUntil: formatDateOnly(contract.validUntil),
    notes: contract.notes,
    sourceQuoteNumber: sourceQuoteNumber ?? null,
    clauses: ordered.map((clause, index) => ({
      number: index + 1,
      title: clause.title,
      body: clause.body,
    })),
    money: moneySummary(contract),
    commercial: commercialTerms(contract),
    ...signedFields(contract),
  };
}
