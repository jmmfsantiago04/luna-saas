import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  contractDraftFieldsSchema,
  parseContractDraftFields,
  parseTemplateFields,
  templateFieldsSchema,
} from "./validation";

const validClause = {
  title: "Contratante",
  body: "O contratante {{cliente}} pagará {{valor_total}} até a data do evento ({{data_evento}}).",
};

const validTemplate = {
  name: "Modelo casamento",
  clauses: [validClause],
};

function messages(parsed: ReturnType<typeof parseTemplateFields>): string[] {
  if (parsed.success) return [];
  return parsed.error.issues.map((issue) => issue.message);
}

describe("templateFieldsSchema", () => {
  it("accepts a valid template with known placeholders", () => {
    const parsed = parseTemplateFields(validTemplate);
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.name, "Modelo casamento");
      assert.equal(parsed.data.clauses.length, 1);
      assert.equal(parsed.data.clauses[0]!.title, "Contratante");
      assert.match(parsed.data.clauses[0]!.body, /{{cliente}}/);
    }
  });

  it("rejects an empty name", () => {
    assert.equal(parseTemplateFields({ ...validTemplate, name: "" }).success, false);
    assert.equal(parseTemplateFields({ ...validTemplate, name: "   " }).success, false);
    assert.equal(parseTemplateFields({ clauses: [validClause] }).success, false);
    assert.equal(
      messages(parseTemplateFields({ ...validTemplate, name: "" })).some((m) => /Nome/.test(m)),
      true,
    );
  });

  it("rejects a template with no clauses", () => {
    const parsed = parseTemplateFields({ name: "Modelo", clauses: [] });
    assert.equal(parsed.success, false);
    assert.equal(messages(parsed).includes("Inclua pelo menos uma cláusula"), true);
    assert.equal(parseTemplateFields({ name: "Modelo" }).success, false);
  });

  it("rejects a clause missing title or body", () => {
    assert.equal(
      parseTemplateFields({ name: "Modelo", clauses: [{ title: "", body: "Texto da cláusula." }] }).success,
      false,
    );
    assert.equal(
      parseTemplateFields({ name: "Modelo", clauses: [{ title: "Título", body: "" }] }).success,
      false,
    );
    assert.equal(
      parseTemplateFields({ name: "Modelo", clauses: [{ title: "Título" }] }).success,
      false,
    );
    assert.equal(
      parseTemplateFields({ name: "Modelo", clauses: [{ body: "Texto da cláusula." }] }).success,
      false,
    );
  });

  it("rejects an unknown placeholder and includes its name in the PT message", () => {
    const parsed = parseTemplateFields({
      name: "Modelo",
      clauses: [{ title: "Pagamento", body: "Pagamento via {{pix_copia_cola}}." }],
    });
    assert.equal(parsed.success, false);
    assert.equal(messages(parsed).includes("Placeholder desconhecido: {{pix_copia_cola}}"), true);
  });

  it("accepts a known placeholder with spaces inside the braces", () => {
    const parsed = parseTemplateFields({
      name: "Modelo",
      clauses: [{ title: "Contratante", body: "O contratante é {{ cliente }}." }],
    });
    assert.equal(parsed.success, true);
  });

  it("rejects unexpected keys (strict), including organizationId", () => {
    assert.equal(
      parseTemplateFields({ ...validTemplate, organizationId: "should-not-pass" }).success,
      false,
    );
    assert.equal(templateFieldsSchema.safeParse({ ...validTemplate, extra: true }).success, false);
    assert.equal(
      parseTemplateFields({
        name: "Modelo",
        clauses: [{ ...validClause, unexpected: true }],
      }).success,
      false,
    );
  });
});

describe("contractDraftFieldsSchema", () => {
  it("accepts a valid draft with optional title and notes", () => {
    const parsed = parseContractDraftFields({
      title: "  Contrato Ana Souza  ",
      notes: "  Revisão interna  ",
      clauses: [validClause],
    });
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.title, "Contrato Ana Souza");
      assert.equal(parsed.data.notes, "Revisão interna");
      assert.equal(parsed.data.clauses.length, 1);
    }

    const minimal = parseContractDraftFields({ clauses: [validClause] });
    assert.equal(minimal.success, true);
    if (minimal.success) {
      assert.equal(minimal.data.title, null);
      assert.equal(minimal.data.notes, null);
    }
  });

  it("rejects totalCents on a draft (strict; money is not a form field)", () => {
    assert.equal(
      parseContractDraftFields({
        clauses: [validClause],
        totalCents: 190_000,
      }).success,
      false,
    );
    assert.equal(
      contractDraftFieldsSchema.safeParse({ clauses: [validClause], organizationId: "nope" }).success,
      false,
    );
  });
});
