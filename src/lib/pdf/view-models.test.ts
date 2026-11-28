import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatPdfDateTime } from "@/lib/pdf/datetime";
import { formatBRL } from "@/lib/money";
import {
  SIGNED_NOT_ELECTRONIC_NOTICE,
  toContractPdfModel,
  toQuotePdfModel,
  type ContractPdfContractInput,
  type QuotePdfClientInput,
  type QuotePdfItemInput,
  type QuotePdfQuoteInput,
} from "./view-models";

const ELECTRONIC_PHRASE = "assinado eletronicamente";

function quote(overrides: Partial<QuotePdfQuoteInput> = {}): QuotePdfQuoteInput {
  return {
    number: 5,
    status: "sent",
    title: "Casamento Ana",
    eventDate: "2026-12-20",
    validUntil: "2026-11-30",
    notes: "Observações do orçamento",
    orgNameSnapshot: "Luna Bahia",
    subtotalCents: 200_000,
    discountCents: 10_000,
    totalCents: 190_000,
    reservationCents: 57_000,
    travelCents: 20_000,
    applyCashDiscount: true,
    cashDiscountPercent: 5,
    reservationPercent: 30,
    commercialNotes: "Saldo até a data do evento.",
    storiesDeliveryDays: 1,
    galleryDeliveryDays: 7,
    alignmentDaysBefore: 15,
    ...overrides,
  };
}

const madeleine: QuotePdfItemInput = {
  name: "MADELEINE",
  description: "Cerimônia e festa",
  durationMinutes: 360,
  quantity: 1,
  unitPriceCents: 150_000,
  extraHours: 1,
  extraHourPriceCents: 30_000,
  plusTravel: true,
  deliverables: ["Stories no dia seguinte"],
  lineTotalCents: 180_000,
};

function client(overrides: Partial<QuotePdfClientInput> = {}): QuotePdfClientInput {
  return {
    name: "Maria Souza",
    email: "maria@example.com",
    phone: "71999999999",
    document: "123.456.789-00",
    contact: "Ana",
    addressStreet: "Rua A, 10",
    addressCity: "Salvador",
    addressState: "BA",
    addressZip: "40000-000",
    ...overrides,
  };
}

function contract(overrides: Partial<ContractPdfContractInput> = {}): ContractPdfContractInput {
  return {
    number: 3,
    status: "draft",
    title: "Casamento Ana",
    notes: "Notas do contrato",
    eventDate: "2026-12-20",
    validUntil: "2026-11-30",
    orgNameSnapshot: "Luna Bahia",
    clientNameSnapshot: "Maria Souza",
    subtotalCents: 200_000,
    discountCents: 10_000,
    totalCents: 190_000,
    reservationCents: 57_000,
    travelCents: 20_000,
    applyCashDiscount: true,
    cashDiscountPercent: 5,
    reservationPercent: 30,
    commercialNotes: "Saldo até a data do evento.",
    storiesDeliveryDays: 1,
    galleryDeliveryDays: 7,
    alignmentDaysBefore: 15,
    signedAt: null,
    ...overrides,
  };
}

const clauses = [
  { sortOrder: 1, title: "Valor e data", body: "O valor total é R$ 1.900,00." },
  { sortOrder: 0, title: "Partes", body: "Este contrato é firmado com Maria Souza." },
];

describe("toQuotePdfModel", () => {
  it("uses live client contact, snapshot money and timezone-free dates", () => {
    const model = toQuotePdfModel(quote(), client(), [madeleine]);

    assert.equal(model.filename, "maria-souza-orcamento-5.pdf");
    assert.equal(model.orgName, "Luna Bahia");
    assert.equal(model.statusLabel, "Enviado");
    assert.equal(model.isDraft, false);
    assert.equal(model.client.name, "Maria Souza");
    assert.equal(model.client.email, "maria@example.com");
    assert.equal(model.client.phone, "71999999999");
    assert.equal(model.client.document, "123.456.789-00");
    assert.equal(model.client.contact, "Ana");
    assert.equal(model.client.address, "Rua A, 10, Salvador, BA, 40000-000");
    assert.equal(model.eventDate, "20/12/2026");
    assert.equal(model.validUntil, "30/11/2026");
    assert.equal(model.money.total, formatBRL(190_000));
    assert.equal(model.money.subtotal, formatBRL(200_000));
    assert.equal(model.money.travel, formatBRL(20_000));
    assert.equal(model.money.itemsSubtotal, formatBRL(180_000));
    assert.equal(model.money.discount, formatBRL(10_000));
    assert.equal(model.money.discountPercent, 5);
    assert.equal(model.money.reservation, formatBRL(57_000));
    assert.equal(model.items.length, 1);
    assert.equal(model.items[0]!.name, "MADELEINE");
    assert.equal(model.items[0]!.unitPrice, formatBRL(150_000));
    assert.equal(model.items[0]!.lineTotal, formatBRL(180_000));
    assert.equal(model.items[0]!.extraHourPrice, formatBRL(30_000));
    assert.equal(model.items[0]!.plusTravel, true);
    assert.equal(model.commercial.cashDiscountApplied, true);
    assert.equal(model.commercial.reservationPercent, 30);
  });

  it("marks drafts with the Rascunho flag and PT status label", () => {
    const model = toQuotePdfModel(quote({ status: "draft" }), client());
    assert.equal(model.isDraft, true);
    assert.equal(model.statusLabel, "Rascunho");
  });

  it("uses the current client name even when it differs from an older label", () => {
    const model = toQuotePdfModel(quote(), client({ name: "Maria Souza Silva" }));
    assert.equal(model.client.name, "Maria Souza Silva");
    assert.equal(model.filename, "maria-souza-silva-orcamento-5.pdf");
  });

  it("hides travel and discount lines when they do not apply", () => {
    const model = toQuotePdfModel(
      quote({
        travelCents: 0,
        applyCashDiscount: false,
        discountCents: 0,
        reservationCents: null,
        reservationPercent: 30,
        subtotalCents: 150_000,
        totalCents: 150_000,
      }),
      client(),
    );
    assert.equal(model.money.travel, null);
    assert.equal(model.money.itemsSubtotal, null);
    assert.equal(model.money.discount, null);
    assert.equal(model.money.discountApplied, false);
    assert.equal(model.money.reservation, null);
  });
});

describe("toContractPdfModel", () => {
  it("uses clientNameSnapshot, snapshot money and timezone-free dates", () => {
    const model = toContractPdfModel(contract(), clauses);
    assert.equal(model.filename, "maria-souza-contrato-3.pdf");
    assert.equal(model.client.name, "Maria Souza");
    assert.equal(model.client.email, null);
    assert.equal(model.isDraft, true);
    assert.equal(model.statusLabel, "Rascunho");
    assert.equal(model.eventDate, "20/12/2026");
    assert.equal(model.money.total, formatBRL(190_000));
    assert.equal(model.signedLine, null);
    assert.equal(model.signedNotice, null);
    assert.equal(model.sourceQuoteNumber, null);
    assert.equal(model.clauses.length, 2);
    assert.equal(model.clauses[0]!.number, 1);
    assert.equal(model.clauses[0]!.title, "Partes");
    assert.equal(model.clauses[1]!.title, "Valor e data");
  });

  it("does not use a later client rename; the snapshot name stays", () => {
    const model = toContractPdfModel(contract({ clientNameSnapshot: "Maria Souza" }), clauses);
    assert.equal(model.client.name, "Maria Souza");
    assert.notEqual(model.client.name, "Nome Atualizado");
  });

  it("adds the internal signed line and the not-electronic notice, never 'assinado eletronicamente'", () => {
    const signedAt = new Date("2026-11-25T18:30:00.000Z"); // 15:30 in America/Bahia (UTC-3)
    const model = toContractPdfModel(contract({ status: "signed", signedAt }), clauses);
    assert.equal(model.isDraft, false);
    assert.equal(model.statusLabel, "Assinado");
    assert.equal(model.signedLine, `Assinatura registrada internamente em ${formatPdfDateTime(signedAt)}.`);
    assert.equal(model.signedLine, "Assinatura registrada internamente em 25/11/2026 15:30.");
    assert.equal(model.signedNotice, SIGNED_NOT_ELECTRONIC_NOTICE);
    const blob = JSON.stringify(model).toLowerCase();
    assert.equal(blob.includes(ELECTRONIC_PHRASE), false);
    assert.equal((model.signedLine ?? "").toLowerCase().includes(ELECTRONIC_PHRASE), false);
    assert.equal((model.signedNotice ?? "").toLowerCase().includes(ELECTRONIC_PHRASE), false);
    assert.match(model.signedLine ?? "", /Assinatura registrada internamente em /);
  });

  it("omits the signed line for sent or cancelled contracts", () => {
    const sent = toContractPdfModel(contract({ status: "sent", signedAt: null }), clauses);
    assert.equal(sent.signedLine, null);
    assert.equal(sent.signedNotice, null);
    assert.equal(sent.statusLabel, "Enviado");
    const cancelled = toContractPdfModel(contract({ status: "cancelled" }), clauses);
    assert.equal(cancelled.signedLine, null);
    assert.equal(cancelled.statusLabel, "Cancelado");
  });

  it("records the optional source quote number when provided", () => {
    const without = toContractPdfModel(contract(), clauses);
    assert.equal(without.sourceQuoteNumber, null);
    const withNumber = toContractPdfModel(contract(), clauses, 5);
    assert.equal(withNumber.sourceQuoteNumber, 5);
    assert.equal(withNumber.filename, "maria-souza-contrato-3.pdf");
  });
});
