import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  parseCancelReceivable,
  parseMarkReceivablePaid,
  parseUpdateReceivableDueDate,
} from "./validation";

function messages(
  parsed:
    | ReturnType<typeof parseUpdateReceivableDueDate>
    | ReturnType<typeof parseMarkReceivablePaid>
    | ReturnType<typeof parseCancelReceivable>,
): string[] {
  if (parsed.success) return [];
  return parsed.error.issues.map((issue) => issue.message);
}

describe("updateReceivableDueDateSchema", () => {
  it("accepts a required YYYY-MM-DD due date and trims whitespace", () => {
    const parsed = parseUpdateReceivableDueDate({ dueDate: "  2026-12-20  " });
    assert.equal(parsed.success, true);
    if (parsed.success) assert.equal(parsed.data.dueDate, "2026-12-20");
  });

  it("rejects a missing, empty, or invalid date", () => {
    assert.equal(parseUpdateReceivableDueDate({}).success, false);
    assert.equal(parseUpdateReceivableDueDate({ dueDate: "" }).success, false);
    assert.equal(parseUpdateReceivableDueDate({ dueDate: "   " }).success, false);
    assert.equal(parseUpdateReceivableDueDate({ dueDate: "20/12/2026" }).success, false);
    assert.equal(parseUpdateReceivableDueDate({ dueDate: "2026-13-01" }).success, false);
    assert.equal(
      messages(parseUpdateReceivableDueDate({ dueDate: "20/12/2026" })).some((m) => /Data/.test(m)),
      true,
    );
  });

  it("rejects extra keys such as organizationId", () => {
    const parsed = parseUpdateReceivableDueDate({
      dueDate: "2026-12-20",
      organizationId: "11111111-1111-4111-8111-111111111111",
    });
    assert.equal(parsed.success, false);
  });
});

describe("markReceivablePaidSchema", () => {
  it("accepts an empty payload or a valid payment method", () => {
    assert.equal(parseMarkReceivablePaid({}).success, true);
    assert.equal(parseMarkReceivablePaid({ paymentMethod: undefined }).success, true);
    assert.equal(parseMarkReceivablePaid({ paymentMethod: "" }).success, true);
    for (const method of ["pix", "transfer", "cash", "other"] as const) {
      const parsed = parseMarkReceivablePaid({ paymentMethod: method });
      assert.equal(parsed.success, true, method);
      if (parsed.success) assert.equal(parsed.data.paymentMethod, method);
    }
  });

  it("rejects an invalid payment method and extra keys", () => {
    const invalid = parseMarkReceivablePaid({ paymentMethod: "boleto" });
    assert.equal(invalid.success, false);
    assert.equal(messages(invalid).includes("Meio de pagamento inválido"), true);
    assert.equal(
      parseMarkReceivablePaid({ paymentMethod: "pix", organizationId: "x" }).success,
      false,
    );
  });
});

describe("cancelReceivableSchema", () => {
  it("accepts an empty object and rejects extra keys", () => {
    assert.equal(parseCancelReceivable({}).success, true);
    assert.equal(parseCancelReceivable({ organizationId: "x" }).success, false);
    assert.equal(parseCancelReceivable({ reason: "teste" }).success, false);
  });
});
