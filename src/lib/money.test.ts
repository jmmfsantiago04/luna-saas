import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatBRL, parseBRL } from "./money";

describe("parseBRL", () => {
  it("parses Luna package prices into cents", () => {
    assert.equal(parseBRL("1.500"), 150_000);
    assert.equal(parseBRL("1.500,00"), 150_000);
    assert.equal(parseBRL("1500"), 150_000);
    assert.equal(parseBRL("R$ 1.500,00"), 150_000);
    assert.equal(parseBRL("1.950"), 195_000);
    assert.equal(parseBRL("2.500"), 250_000);
    assert.equal(parseBRL("300"), 30_000);
  });

  it("maps empty or whitespace to null", () => {
    assert.equal(parseBRL(""), null);
    assert.equal(parseBRL("   "), null);
  });

  it("rejects invalid, negative, and more than two decimal places", () => {
    assert.equal(parseBRL("abc"), null);
    assert.equal(parseBRL("-10"), null);
    assert.equal(parseBRL("1,234"), null);
  });
});

describe("formatBRL", () => {
  it("formats cents as pt-BR currency", () => {
    const formatted = formatBRL(150_000).replace(/[\s\u00a0\u202f]/g, " ");
    assert.match(formatted, /R\$/);
    assert.match(formatted, /1\.500,00/);
    assert.equal(formatBRL(30_000).replace(/[\s\u00a0\u202f]/g, " ").includes("300,00"), true);
  });

  it("round-trips through parseBRL for Luna values", () => {
    for (const cents of [0, 30_000, 150_000, 195_000, 250_000]) {
      assert.equal(parseBRL(formatBRL(cents)), cents);
    }
  });
});
