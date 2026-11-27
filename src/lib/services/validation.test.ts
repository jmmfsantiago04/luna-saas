import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SERVICE_DELIVERABLE_MAX,
  SERVICE_DELIVERABLES_MAX,
  SERVICE_DESCRIPTION_MAX,
  SERVICE_NAME_MAX,
  parseServiceFields,
  serviceFieldsSchema,
} from "./validation";

const base = {
  name: "MADELEINE",
  durationHours: "6",
  price: "1.500,00",
};

describe("serviceFieldsSchema", () => {
  it("accepts a Luna package and converts BRL to cents", () => {
    const parsed = parseServiceFields({
      ...base,
      description: "  Cobertura de 6h  ",
      extraHourPrice: "300",
      plusTravel: "on",
      deliverables: "Stories no dia seguinte\n\n  Galeria em 7 dias  \n",
    });
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.name, "MADELEINE");
      assert.equal(parsed.data.description, "Cobertura de 6h");
      assert.equal(parsed.data.durationHours, 6);
      assert.equal(parsed.data.priceCents, 150_000);
      assert.equal(parsed.data.extraHourPriceCents, 30_000);
      assert.equal(parsed.data.plusTravel, true);
      assert.deepEqual(parsed.data.deliverables, [
        "Stories no dia seguinte",
        "Galeria em 7 dias",
      ]);
    }
  });

  it("accepts other Luna prices and duration as a number", () => {
    const eloisa = parseServiceFields({ name: "ÉLOISE", durationHours: 8, price: "1.950" });
    assert.equal(eloisa.success, true);
    if (eloisa.success) {
      assert.equal(eloisa.data.durationHours, 8);
      assert.equal(eloisa.data.priceCents, 195_000);
      assert.equal(eloisa.data.extraHourPriceCents, null);
      assert.equal(eloisa.data.plusTravel, false);
      assert.deepEqual(eloisa.data.deliverables, []);
    }

    const blanche = parseServiceFields({ name: "BLANCHE", durationHours: "10", price: "R$ 2.500,00" });
    assert.equal(blanche.success, true);
    if (blanche.success) assert.equal(blanche.data.priceCents, 250_000);
  });

  it("trims name and rejects empty, whitespace-only, or oversized name", () => {
    const ok = parseServiceFields({ ...base, name: "  MADELEINE  " });
    assert.equal(ok.success, true);
    if (ok.success) assert.equal(ok.data.name, "MADELEINE");

    assert.equal(parseServiceFields({ ...base, name: "" }).success, false);
    assert.equal(parseServiceFields({ ...base, name: "   " }).success, false);
    assert.equal(parseServiceFields({ durationHours: "6", price: "1500" }).success, false);
    assert.equal(
      parseServiceFields({ ...base, name: "a".repeat(SERVICE_NAME_MAX + 1) }).success,
      false,
    );
    assert.equal(
      parseServiceFields({ ...base, name: "a".repeat(SERVICE_NAME_MAX) }).success,
      true,
    );
  });

  it("maps empty description to null and enforces the max length", () => {
    const empty = parseServiceFields({ ...base, description: "  " });
    assert.equal(empty.success, true);
    if (empty.success) assert.equal(empty.data.description, null);

    assert.equal(
      parseServiceFields({ ...base, description: "a".repeat(SERVICE_DESCRIPTION_MAX) }).success,
      true,
    );
    assert.equal(
      parseServiceFields({ ...base, description: "a".repeat(SERVICE_DESCRIPTION_MAX + 1) }).success,
      false,
    );
  });

  it("requires durationHours as an integer from 1 to 24", () => {
    assert.equal(parseServiceFields({ ...base, durationHours: 1 }).success, true);
    assert.equal(parseServiceFields({ ...base, durationHours: 24 }).success, true);
    assert.equal(parseServiceFields({ ...base, durationHours: 0 }).success, false);
    assert.equal(parseServiceFields({ ...base, durationHours: 25 }).success, false);
    assert.equal(parseServiceFields({ ...base, durationHours: "6.5" }).success, false);
    assert.equal(parseServiceFields({ ...base, durationHours: "" }).success, false);
    assert.equal(parseServiceFields({ name: base.name, price: base.price }).success, false);
  });

  it("requires a valid BRL price and maps it to priceCents", () => {
    const ok = parseServiceFields({ ...base, price: "1500" });
    assert.equal(ok.success, true);
    if (ok.success) assert.equal(ok.data.priceCents, 150_000);

    assert.equal(parseServiceFields({ ...base, price: "" }).success, false);
    assert.equal(parseServiceFields({ ...base, price: "abc" }).success, false);
    assert.equal(parseServiceFields({ ...base, price: "-10" }).success, false);
    assert.equal(parseServiceFields({ name: base.name, durationHours: "6" }).success, false);
  });

  it("maps empty extraHourPrice to null and rejects invalid amounts", () => {
    const empty = parseServiceFields({ ...base, extraHourPrice: "  " });
    assert.equal(empty.success, true);
    if (empty.success) assert.equal(empty.data.extraHourPriceCents, null);

    const ok = parseServiceFields({ ...base, extraHourPrice: "R$ 300,00" });
    assert.equal(ok.success, true);
    if (ok.success) assert.equal(ok.data.extraHourPriceCents, 30_000);

    assert.equal(parseServiceFields({ ...base, extraHourPrice: "abc" }).success, false);
    assert.equal(parseServiceFields({ ...base, extraHourPrice: "1,234" }).success, false);
  });

  it("treats plusTravel 'on' as true and missing as false", () => {
    const on = parseServiceFields({ ...base, plusTravel: "on" });
    assert.equal(on.success, true);
    if (on.success) assert.equal(on.data.plusTravel, true);

    const missing = parseServiceFields(base);
    assert.equal(missing.success, true);
    if (missing.success) assert.equal(missing.data.plusTravel, false);
  });

  it("parses deliverable lines, ignores blanks, and enforces 20x200 limits", () => {
    const ok = parseServiceFields({
      ...base,
      deliverables: "Uma\n\n  Duas  \n\n",
    });
    assert.equal(ok.success, true);
    if (ok.success) assert.deepEqual(ok.data.deliverables, ["Uma", "Duas"]);

    const maxItems = parseServiceFields({
      ...base,
      deliverables: Array.from({ length: SERVICE_DELIVERABLES_MAX }, (_, i) => `Item ${i + 1}`).join("\n"),
    });
    assert.equal(maxItems.success, true);

    const tooMany = parseServiceFields({
      ...base,
      deliverables: Array.from({ length: SERVICE_DELIVERABLES_MAX + 1 }, (_, i) => `Item ${i + 1}`).join("\n"),
    });
    assert.equal(tooMany.success, false);

    assert.equal(
      parseServiceFields({ ...base, deliverables: "a".repeat(SERVICE_DELIVERABLE_MAX) }).success,
      true,
    );
    assert.equal(
      parseServiceFields({ ...base, deliverables: "a".repeat(SERVICE_DELIVERABLE_MAX + 1) }).success,
      false,
    );
  });

  it("rejects unexpected keys (strict), including organizationId", () => {
    assert.equal(
      parseServiceFields({ ...base, organizationId: "should-not-pass" }).success,
      false,
    );
    assert.equal(serviceFieldsSchema.safeParse({ ...base, extra: true }).success, false);
  });
});
