import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildPdfFilename, slugifyName } from "./filename";

describe("slugifyName", () => {
  it("lowercases and hyphenates a simple name", () => {
    assert.equal(slugifyName("Maria Souza"), "maria-souza");
  });

  it("strips accents without shifting letters", () => {
    assert.equal(slugifyName("José da Conceição"), "jose-da-conceicao");
    assert.equal(slugifyName("João"), "joao");
  });

  it("collapses spaces, punctuation and repeated hyphens, and trims edges", () => {
    assert.equal(slugifyName("  MARIA   SOUZA  "), "maria-souza");
    assert.equal(slugifyName("Ana / Maria"), "ana-maria");
    assert.equal(slugifyName("--Ana--Maria--"), "ana-maria");
  });

  it("caps the slug at 60 characters and does not leave a trailing hyphen", () => {
    const long = `Maria ${"Souza".repeat(20)}`;
    const slug = slugifyName(long);
    assert.ok(slug.length <= 60);
    assert.equal(slug.endsWith("-"), false);
    assert.equal(slug.startsWith("maria-"), true);
  });

  it("falls back to 'cliente' when the name is empty or has no letters or digits", () => {
    assert.equal(slugifyName(""), "cliente");
    assert.equal(slugifyName("   "), "cliente");
    assert.equal(slugifyName("---"), "cliente");
    assert.equal(slugifyName("..."), "cliente");
  });
});

describe("buildPdfFilename", () => {
  it("builds the agreed names with a number suffix", () => {
    assert.equal(buildPdfFilename("contrato", "Maria Souza", 3), "maria-souza-contrato-3.pdf");
    assert.equal(buildPdfFilename("orcamento", "Maria Souza", 5), "maria-souza-orcamento-5.pdf");
  });

  it("uses the 'cliente' fallback in the filename when the name cannot be slugified", () => {
    assert.equal(buildPdfFilename("contrato", "---", 1), "cliente-contrato-1.pdf");
  });
});
