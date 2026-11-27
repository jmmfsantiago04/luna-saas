import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatBahiaDateTime,
  parseBahiaDateTime,
  toBahiaDateTimeLocal,
} from "./dates";

describe("dates (America/Bahia)", () => {
  const instant = new Date("2026-01-01T02:30:00.000Z"); // 31/12/2025 23:30 na Bahia

  it("formats a UTC instant as Bahia date and time", () => {
    const formatted = formatBahiaDateTime(instant);
    assert.match(formatted, /31\/12\/2025/);
    assert.match(formatted, /23:30/);
  });

  it("writes datetime-local in Bahia wall time", () => {
    assert.equal(toBahiaDateTimeLocal(instant), "2025-12-31T23:30");
  });

  it("round-trips through parseBahiaDateTime", () => {
    const local = toBahiaDateTimeLocal(instant);
    const parsed = parseBahiaDateTime(local);
    assert.ok(parsed);
    assert.equal(parsed.toISOString(), "2026-01-01T02:30:00.000Z");
  });
});
