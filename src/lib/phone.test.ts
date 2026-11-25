import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { toWhatsAppNumber, whatsAppUrl } from "./phone";

describe("toWhatsAppNumber", () => {
  it("aceita celular formatado (11 dígitos) e prefixa 55", () => {
    assert.equal(toWhatsAppNumber("(71) 99999-1234"), "5571999991234");
  });
  it("aceita telefone fixo (10 dígitos) e prefixa 55", () => {
    assert.equal(toWhatsAppNumber("(71) 3333-1234"), "557133331234");
  });
  it("aceita número já com +55", () => {
    assert.equal(toWhatsAppNumber("+55 71 99999-1234"), "5571999991234");
  });
  it("mantém dígitos que já começam com 55 (12 ou 13)", () => {
    assert.equal(toWhatsAppNumber("557133331234"), "557133331234");
    assert.equal(toWhatsAppNumber("55 71 99999-1234"), "5571999991234");
  });
  it("rejeita vazio, nulo, curto, longo ou DDI inválido", () => {
    assert.equal(toWhatsAppNumber(null), null);
    assert.equal(toWhatsAppNumber(undefined), null);
    assert.equal(toWhatsAppNumber(""), null);
    assert.equal(toWhatsAppNumber("   "), null);
    assert.equal(toWhatsAppNumber("719999"), null);
    assert.equal(toWhatsAppNumber("551199999123456"), null);
    assert.equal(toWhatsAppNumber("351999991234"), null);
  });
});

describe("whatsAppUrl", () => {
  it("monta wa.me ou devolve null", () => {
    assert.equal(whatsAppUrl("(71) 99999-1234"), "https://wa.me/5571999991234");
    assert.equal(whatsAppUrl(null), null);
  });
});
