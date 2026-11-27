import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  INTERACTION_CONTENT_MAX,
  INTERACTION_TYPES,
  interactionFieldsSchema,
  parseInteractionFields,
} from "./interaction-validation";

const base = {
  type: "note" as const,
  content: "Ligação de follow-up",
  occurredAt: "2026-11-25T15:30",
};

describe("interactionFieldsSchema", () => {
  it("accepts the four types and rejects unknown", () => {
    for (const type of INTERACTION_TYPES) {
      const parsed = parseInteractionFields({ ...base, type });
      assert.equal(parsed.success, true);
      if (parsed.success) assert.equal(parsed.data.type, type);
    }

    assert.equal(parseInteractionFields({ ...base, type: "email" }).success, false);
    assert.equal(parseInteractionFields({ ...base, type: "NOTE" }).success, false);
    assert.equal(
      parseInteractionFields({ content: base.content, occurredAt: base.occurredAt }).success,
      false,
    );
  });

  it("trims content and rejects empty, whitespace-only, or oversize content", () => {
    const ok = parseInteractionFields({ ...base, content: "  Olá  " });
    assert.equal(ok.success, true);
    if (ok.success) assert.equal(ok.data.content, "Olá");

    assert.equal(parseInteractionFields({ ...base, content: "" }).success, false);
    assert.equal(parseInteractionFields({ ...base, content: "   " }).success, false);
    assert.equal(
      parseInteractionFields({ ...base, content: "a".repeat(INTERACTION_CONTENT_MAX + 1) }).success,
      false,
    );
    assert.equal(
      parseInteractionFields({ ...base, content: "a".repeat(INTERACTION_CONTENT_MAX) }).success,
      true,
    );
  });

  it("converts 2026-11-25T15:30 from Bahia to UTC", () => {
    const parsed = parseInteractionFields(base);
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.ok(parsed.data.occurredAt instanceof Date);
      assert.equal(parsed.data.occurredAt.toISOString(), "2026-11-25T18:30:00.000Z");
    }
  });

  it("rejects bad format, impossible dates, and future dates", () => {
    assert.equal(parseInteractionFields({ ...base, occurredAt: "25/11/2026 15:30" }).success, false);
    assert.equal(parseInteractionFields({ ...base, occurredAt: "2026-11-25 15:30" }).success, false);
    assert.equal(parseInteractionFields({ ...base, occurredAt: "2026-11-25T15:30:00" }).success, false);
    assert.equal(parseInteractionFields({ ...base, occurredAt: "2026-02-30T10:00" }).success, false);
    assert.equal(parseInteractionFields({ ...base, occurredAt: "2099-01-01T12:00" }).success, false);
  });

  it("rejects unexpected keys (strict)", () => {
    assert.equal(parseInteractionFields({ ...base, extra: true }).success, false);
    assert.equal(
      interactionFieldsSchema.safeParse({ ...base, organizationId: "should-not-pass" }).success,
      false,
    );
  });
});
