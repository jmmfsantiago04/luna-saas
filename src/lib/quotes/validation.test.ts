import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  QUOTE_ITEM_NAME_MAX,
  QUOTE_NOTES_MAX,
  QUOTE_TITLE_MAX,
  parseQuoteFields,
  quoteFieldsSchema,
} from "./validation";

const CLIENT_ID = "11111111-1111-4111-8111-111111111111";
const SERVICE_ID = "22222222-2222-4222-8222-222222222222";

const madeleineItem = {
  name: "MADELEINE",
  durationHours: "6",
  quantity: "1",
  unitPrice: "1.500,00",
  extraHours: "1",
  extraHourPrice: "300",
  plusTravel: "on",
};

const base = {
  clientId: CLIENT_ID,
  items: [madeleineItem],
};

function messages(parsed: ReturnType<typeof parseQuoteFields>): string[] {
  if (parsed.success) return [];
  return parsed.error.issues.map((issue) => issue.message);
}

describe("quoteFieldsSchema", () => {
  it("accepts a Luna MADELEINE quote and converts BRL to cents", () => {
    const parsed = parseQuoteFields({
      ...base,
      title: "  Casamento Ana e Bruno  ",
      eventDate: "2026-12-20",
      validUntil: "2026-12-20",
      notes: "  Pacote com 1h extra  ",
      travel: "200,00",
      applyCashDiscount: "on",
      items: [
        {
          ...madeleineItem,
          serviceId: SERVICE_ID,
          description: "  Cobertura de 6h  ",
          deliverables: "Stories no dia seguinte\n\n  Galeria em 7 dias  \n",
        },
      ],
    });
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.clientId, CLIENT_ID);
      assert.equal(parsed.data.title, "Casamento Ana e Bruno");
      assert.equal(parsed.data.eventDate, "2026-12-20");
      assert.equal(parsed.data.validUntil, "2026-12-20");
      assert.equal(parsed.data.notes, "Pacote com 1h extra");
      assert.equal(parsed.data.travelCents, 20_000);
      assert.equal(parsed.data.applyCashDiscount, true);
      assert.equal(parsed.data.items.length, 1);
      const item = parsed.data.items[0];
      assert.equal(item.serviceId, SERVICE_ID);
      assert.equal(item.name, "MADELEINE");
      assert.equal(item.description, "Cobertura de 6h");
      assert.equal(item.durationHours, 6);
      assert.equal(item.quantity, 1);
      assert.equal(item.unitPriceCents, 150_000);
      assert.equal(item.extraHours, 1);
      assert.equal(item.extraHourPriceCents, 30_000);
      assert.equal(item.plusTravel, true);
      assert.deepEqual(item.deliverables, [
        "Stories no dia seguinte",
        "Galeria em 7 dias",
      ]);
    }
  });

  it("requires a client UUID and rejects empty or invalid values", () => {
    assert.equal(parseQuoteFields({ items: [madeleineItem] }).success, false);
    assert.equal(parseQuoteFields({ ...base, clientId: "" }).success, false);
    assert.equal(parseQuoteFields({ ...base, clientId: "   " }).success, false);
    assert.equal(parseQuoteFields({ ...base, clientId: "not-a-uuid" }).success, false);
    assert.equal(messages(parseQuoteFields({ items: [madeleineItem] })).some((m) => /Cliente/.test(m)), true);
  });

  it("requires at least one item", () => {
    const empty = parseQuoteFields({ clientId: CLIENT_ID, items: [] });
    assert.equal(empty.success, false);
    assert.equal(messages(empty).includes("Inclua pelo menos um item"), true);

    assert.equal(parseQuoteFields({ clientId: CLIENT_ID }).success, false);
  });

  it("allows a custom item without serviceId and rejects an invalid service UUID", () => {
    const custom = parseQuoteFields({
      clientId: CLIENT_ID,
      items: [{ name: "Ensaio avulso", quantity: 1, unitPrice: "800" }],
    });
    assert.equal(custom.success, true);
    if (custom.success) {
      assert.equal(custom.data.items[0].serviceId, null);
      assert.equal(custom.data.items[0].unitPriceCents, 80_000);
      assert.equal(custom.data.items[0].extraHours, 0);
      assert.equal(custom.data.items[0].durationHours, null);
    }

    const blankService = parseQuoteFields({
      ...base,
      items: [{ ...madeleineItem, serviceId: "  " }],
    });
    assert.equal(blankService.success, true);
    if (blankService.success) assert.equal(blankService.data.items[0].serviceId, null);

    assert.equal(
      parseQuoteFields({
        ...base,
        items: [{ ...madeleineItem, serviceId: "not-a-uuid" }],
      }).success,
      false,
    );
  });

  it("requires quantity as an integer of at least 1", () => {
    assert.equal(parseQuoteFields({ ...base, items: [{ ...madeleineItem, quantity: 2 }] }).success, true);
    assert.equal(parseQuoteFields({ ...base, items: [{ ...madeleineItem, quantity: "2" }] }).success, true);
    assert.equal(parseQuoteFields({ ...base, items: [{ ...madeleineItem, quantity: 0 }] }).success, false);
    assert.equal(parseQuoteFields({ ...base, items: [{ ...madeleineItem, quantity: -1 }] }).success, false);
    assert.equal(parseQuoteFields({ ...base, items: [{ ...madeleineItem, quantity: "1.5" }] }).success, false);
    assert.equal(parseQuoteFields({ ...base, items: [{ ...madeleineItem, quantity: "" }] }).success, false);
    assert.equal(
      parseQuoteFields({
        clientId: CLIENT_ID,
        items: [{ name: "MADELEINE", unitPrice: "1.500,00" }],
      }).success,
      false,
    );
  });

  it("requires extra hours as an integer of at least 0 and defaults missing to 0", () => {
    const missing = parseQuoteFields({
      clientId: CLIENT_ID,
      items: [{ name: "MADELEINE", quantity: 1, unitPrice: "1.500" }],
    });
    assert.equal(missing.success, true);
    if (missing.success) assert.equal(missing.data.items[0].extraHours, 0);

    assert.equal(parseQuoteFields({ ...base, items: [{ ...madeleineItem, extraHours: 0 }] }).success, true);
    assert.equal(parseQuoteFields({ ...base, items: [{ ...madeleineItem, extraHours: "3" }] }).success, true);
    assert.equal(parseQuoteFields({ ...base, items: [{ ...madeleineItem, extraHours: -1 }] }).success, false);
    assert.equal(parseQuoteFields({ ...base, items: [{ ...madeleineItem, extraHours: "1.5" }] }).success, false);
  });

  it("maps empty travel to null and converts optional BRL to travelCents", () => {
    const empty = parseQuoteFields({ ...base, travel: "  " });
    assert.equal(empty.success, true);
    if (empty.success) assert.equal(empty.data.travelCents, null);

    const missing = parseQuoteFields(base);
    assert.equal(missing.success, true);
    if (missing.success) assert.equal(missing.data.travelCents, null);

    const ok = parseQuoteFields({ ...base, travel: "R$ 200,00" });
    assert.equal(ok.success, true);
    if (ok.success) assert.equal(ok.data.travelCents, 20_000);

    assert.equal(parseQuoteFields({ ...base, travel: "abc" }).success, false);
    assert.equal(parseQuoteFields({ ...base, travel: "-10" }).success, false);
    assert.equal(parseQuoteFields({ ...base, travel: "1,234" }).success, false);
  });

  it("treats the cash discount checkbox 'on' as true and missing as false", () => {
    const on = parseQuoteFields({ ...base, applyCashDiscount: "on" });
    assert.equal(on.success, true);
    if (on.success) assert.equal(on.data.applyCashDiscount, true);

    const missing = parseQuoteFields(base);
    assert.equal(missing.success, true);
    if (missing.success) assert.equal(missing.data.applyCashDiscount, false);
  });

  it("accepts optional ISO dates and allows validUntil equal to eventDate", () => {
    const both = parseQuoteFields({
      ...base,
      eventDate: "2026-12-20",
      validUntil: "2026-12-20",
    });
    assert.equal(both.success, true);

    const onlyEvent = parseQuoteFields({ ...base, eventDate: "2026-12-20" });
    assert.equal(onlyEvent.success, true);
    if (onlyEvent.success) {
      assert.equal(onlyEvent.data.eventDate, "2026-12-20");
      assert.equal(onlyEvent.data.validUntil, null);
    }

    const before = parseQuoteFields({
      ...base,
      eventDate: "2026-12-20",
      validUntil: "2026-11-30",
    });
    assert.equal(before.success, true);

    const blank = parseQuoteFields({ ...base, eventDate: "  ", validUntil: "" });
    assert.equal(blank.success, true);
    if (blank.success) {
      assert.equal(blank.data.eventDate, null);
      assert.equal(blank.data.validUntil, null);
    }
  });

  it("rejects validUntil after eventDate and invalid date formats, with PT messages", () => {
    const after = parseQuoteFields({
      ...base,
      eventDate: "2026-12-20",
      validUntil: "2026-12-21",
    });
    assert.equal(after.success, false);
    assert.equal(messages(after).includes("A validade não pode ser depois da data do evento"), true);

    const bad = parseQuoteFields({ ...base, eventDate: "20/12/2026" });
    assert.equal(bad.success, false);
    assert.equal(messages(bad).includes("Data inválida"), true);

    assert.equal(parseQuoteFields({ ...base, validUntil: "2026-13-01" }).success, false);
  });

  it("maps empty title and notes to null and enforces max lengths", () => {
    const empty = parseQuoteFields({ ...base, title: "  ", notes: "   " });
    assert.equal(empty.success, true);
    if (empty.success) {
      assert.equal(empty.data.title, null);
      assert.equal(empty.data.notes, null);
    }

    assert.equal(parseQuoteFields({ ...base, title: "a".repeat(QUOTE_TITLE_MAX) }).success, true);
    assert.equal(parseQuoteFields({ ...base, title: "a".repeat(QUOTE_TITLE_MAX + 1) }).success, false);
    assert.equal(parseQuoteFields({ ...base, notes: "a".repeat(QUOTE_NOTES_MAX) }).success, true);
    assert.equal(parseQuoteFields({ ...base, notes: "a".repeat(QUOTE_NOTES_MAX + 1) }).success, false);
  });

  it("requires an item name and a valid BRL unit price", () => {
    assert.equal(
      parseQuoteFields({
        clientId: CLIENT_ID,
        items: [{ quantity: 1, unitPrice: "1.500,00" }],
      }).success,
      false,
    );
    assert.equal(
      parseQuoteFields({
        ...base,
        items: [{ ...madeleineItem, name: "" }],
      }).success,
      false,
    );
    assert.equal(
      parseQuoteFields({
        ...base,
        items: [{ ...madeleineItem, name: "a".repeat(QUOTE_ITEM_NAME_MAX + 1) }],
      }).success,
      false,
    );
    assert.equal(
      parseQuoteFields({
        clientId: CLIENT_ID,
        items: [{ name: "MADELEINE", quantity: 1, unitPrice: "" }],
      }).success,
      false,
    );
    assert.equal(
      parseQuoteFields({
        clientId: CLIENT_ID,
        items: [{ name: "MADELEINE", quantity: 1, unitPrice: "abc" }],
      }).success,
      false,
    );
  });

  it("rejects unexpected keys (strict), including organizationId", () => {
    assert.equal(
      parseQuoteFields({ ...base, organizationId: "should-not-pass" }).success,
      false,
    );
    assert.equal(quoteFieldsSchema.safeParse({ ...base, extra: true }).success, false);
    assert.equal(
      parseQuoteFields({
        ...base,
        items: [{ ...madeleineItem, unexpected: true }],
      }).success,
      false,
    );
  });
});
