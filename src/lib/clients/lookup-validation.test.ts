import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  LOOKUP_NAME_MAX,
  lookupFieldsSchema,
  parseLookupFields,
} from "./lookup-validation";

describe("lookupFieldsSchema", () => {
  it("accepts a name and trims whitespace", () => {
    const parsed = parseLookupFields({ name: "  Instagram  " });
    assert.equal(parsed.success, true);
    if (parsed.success) assert.equal(parsed.data.name, "Instagram");
  });

  it("rejects missing, empty, or whitespace-only name", () => {
    assert.equal(parseLookupFields({}).success, false);
    assert.equal(parseLookupFields({ name: "" }).success, false);
    assert.equal(parseLookupFields({ name: "   " }).success, false);
  });

  it("rejects a non-string name", () => {
    assert.equal(parseLookupFields({ name: 1 }).success, false);
    assert.equal(parseLookupFields({ name: { a: 1 } }).success, false);
  });

  it("enforces the 80-character max after trim", () => {
    const ok = parseLookupFields({ name: "a".repeat(LOOKUP_NAME_MAX) });
    assert.equal(ok.success, true);
    if (ok.success) assert.equal(ok.data.name.length, LOOKUP_NAME_MAX);

    assert.equal(parseLookupFields({ name: "a".repeat(LOOKUP_NAME_MAX + 1) }).success, false);
    const padded = parseLookupFields({ name: `  ${"b".repeat(LOOKUP_NAME_MAX)}  ` });
    assert.equal(padded.success, true);
  });

  it("rejects unexpected keys (strict), including organizationId", () => {
    assert.equal(parseLookupFields({ name: "Instagram", organizationId: "should-not-pass" }).success, false);
    assert.equal(lookupFieldsSchema.safeParse({ name: "Instagram", extra: true }).success, false);
  });
});
