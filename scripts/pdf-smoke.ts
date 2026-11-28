/**
 * Auth-free smoke check for PDF rendering: a sample quote and
 * sample contract documents. Asserts each buffer starts with %PDF-.
 * When `pdftotext` is on PATH, also checks that contract PDFs never contain
 * "assinado eletronicamente". Run: npx tsx scripts/pdf-smoke.ts
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { renderQuotePdfBuffer } from "../src/lib/pdf/quote-document";
import { renderContractPdfBuffer } from "../src/lib/pdf/contract-document";
import {
  toContractPdfModel,
  toQuotePdfModel,
  type ContractPdfClauseInput,
  type ContractPdfContractInput,
  type QuotePdfClientInput,
  type QuotePdfItemInput,
  type QuotePdfQuoteInput,
} from "../src/lib/pdf/view-models";

const ELECTRONIC_PHRASE = "assinado eletronicamente";

const quote: QuotePdfQuoteInput = {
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
};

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

const wrappingItems: QuotePdfItemInput[] = Array.from({ length: 18 }, (_, index) => ({
  ...madeleine,
  name: `${madeleine.name} ${index + 1}`,
}));

const client: QuotePdfClientInput = {
  name: "Maria Souza",
  email: "maria@example.com",
  phone: "71999999999",
  document: "123.456.789-00",
  contact: "Ana",
  addressStreet: "Rua A, 10",
  addressCity: "Salvador",
  addressState: "BA",
  addressZip: "40000-000",
};

const contractBase: ContractPdfContractInput = {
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
};

const longClauseBody = Array.from(
  { length: 28 },
  (_, i) =>
    `Parágrafo ${i + 1}. O presente contrato regula a prestação dos serviços descritos no orçamento, incluindo prazos, valores e condições de entrega das imagens.`,
).join("\n\n");

const clauses: ContractPdfClauseInput[] = [
  { sortOrder: 0, title: "Partes", body: "Este contrato é firmado entre a contratada Luna Bahia e a contratante Maria Souza." },
  { sortOrder: 1, title: "Valor e data", body: "O valor total é R$ 1.900,00, com reserva de 30% e deslocamento incluso no snapshot comercial." },
  { sortOrder: 2, title: "Entrega e obrigações", body: longClauseBody },
];

function assertPdf(label: string, buffer: Buffer) {
  const header = buffer.subarray(0, 5).toString("utf8");
  if (header !== "%PDF-") {
    console.error(
      "FAIL " + label + ": expected %PDF- prefix, got",
      JSON.stringify(header),
      "bytes=",
      buffer.length,
    );
    process.exit(1);
  }
  console.log("ok " + label + " bytes=" + buffer.length + " header=" + header);
}

function extractTextWithPdftotext(filePath: string): string | null {
  const result = spawnSync("pdftotext", ["-layout", filePath, "-"], {
    encoding: "utf8",
    maxBuffer: 2 * 1024 * 1024,
  });
  if (result.error || result.status !== 0) return null;
  return result.stdout ?? "";
}

function assertNoElectronicPhrase(label: string, filePath: string) {
  const text = extractTextWithPdftotext(filePath);
  if (text === null) {
    console.log("skip text check " + label + " (pdftotext not available)");
    return;
  }
  if (text.toLowerCase().includes(ELECTRONIC_PHRASE)) {
    console.error("FAIL " + label + ": found forbidden phrase " + JSON.stringify(ELECTRONIC_PHRASE));
    process.exit(1);
  }
  if (label.includes("signed") && !/Assinatura registrada internamente em /.test(text)) {
    console.error("FAIL " + label + ": missing internal signed line");
    process.exit(1);
  }
  if (label.includes("signed") && !/Não é uma assinatura eletrônica/.test(text)) {
    console.error("FAIL " + label + ": missing not-electronic notice");
    process.exit(1);
  }
  console.log("ok text " + label + " has no " + JSON.stringify(ELECTRONIC_PHRASE));
}

async function main() {
  const generatedAt = new Date("2026-11-28T18:41:00.000Z"); // 15:41 in America/Bahia
  const sentModel = toQuotePdfModel(quote, client, [madeleine]);
  const sent = await renderQuotePdfBuffer(sentModel, generatedAt);
  assertPdf("quote-sent", sent);

  const draftModel = toQuotePdfModel({ ...quote, status: "draft" }, client, wrappingItems);
  const draft = await renderQuotePdfBuffer(draftModel, generatedAt);
  assertPdf("quote-draft-multipage", draft);

  const outDir = path.join(os.tmpdir(), "luna-pdf-smoke");
  fs.mkdirSync(outDir, { recursive: true });

  const contractDraftModel = toContractPdfModel({ ...contractBase, status: "draft" }, clauses, 5);
  const contractDraft = await renderContractPdfBuffer(contractDraftModel, generatedAt);
  assertPdf("contract-draft", contractDraft);
  const draftPath = path.join(outDir, "contract-draft.pdf");
  fs.writeFileSync(draftPath, contractDraft);
  assertNoElectronicPhrase("contract-draft", draftPath);

  const signedAt = new Date("2026-11-25T18:30:00.000Z"); // 15:30 in America/Bahia
  const contractSignedModel = toContractPdfModel(
    { ...contractBase, status: "signed", signedAt },
    clauses,
    5,
  );
  const contractSigned = await renderContractPdfBuffer(contractSignedModel, generatedAt);
  assertPdf("contract-signed", contractSigned);
  const signedPath = path.join(outDir, "contract-signed.pdf");
  fs.writeFileSync(signedPath, contractSigned);
  assertNoElectronicPhrase("contract-signed", signedPath);

  console.log("wrote " + draftPath);
  console.log("wrote " + signedPath);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
