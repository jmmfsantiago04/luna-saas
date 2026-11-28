import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildPlaceholderValues,
  findUnknownPlaceholders,
  renderClause,
} from "./placeholders";

const snapshot = {
  clientName: "Ana Souza",
  totalCents: 190_000,
  eventDate: "2026-12-20",
};

function compactBRL(value: string) {
  return value.replace(/[\s\u00a0\u202f]/g, " ");
}

describe("buildPlaceholderValues", () => {
  it("formats BRL with formatBRL and the event date as DD/MM/AAAA without shifting the day", () => {
    const values = buildPlaceholderValues(snapshot);
    assert.equal(values.cliente, "Ana Souza");
    assert.match(compactBRL(values.valor_total), /R\$/);
    assert.match(compactBRL(values.valor_total), /1\.900,00/);
    assert.equal(values.data_evento, "20/12/2026");
  });

  it("uses 'a definir' when the event date is missing", () => {
    assert.equal(buildPlaceholderValues({ ...snapshot, eventDate: null }).data_evento, "a definir");
    assert.equal(buildPlaceholderValues({ ...snapshot, eventDate: "" }).data_evento, "a definir");
    assert.equal(buildPlaceholderValues({ ...snapshot, eventDate: "   " }).data_evento, "a definir");
  });
});

describe("renderClause", () => {
  const values = buildPlaceholderValues(snapshot);

  it("replaces all three known placeholders", () => {
    const body =
      "Contratante: {{cliente}}. Valor total: {{valor_total}}. Data do evento: {{data_evento}}.";
    const rendered = renderClause(body, values);
    assert.match(rendered, /Contratante: Ana Souza\./);
    assert.match(compactBRL(rendered), /Valor total: R\$ 1\.900,00\./);
    assert.match(rendered, /Data do evento: 20\/12\/2026\./);
    assert.equal(findUnknownPlaceholders(body).length, 0);
  });

  it("replaces a repeated placeholder every time it appears", () => {
    const rendered = renderClause("{{cliente}} e {{cliente}}", values);
    assert.equal(rendered, "Ana Souza e Ana Souza");
  });

  it("tolerates spaces inside the braces", () => {
    const rendered = renderClause("{{ cliente }} / {{  valor_total  }} / {{data_evento}}", values);
    assert.match(rendered, /^Ana Souza \/ /);
    assert.match(compactBRL(rendered), /R\$ 1\.900,00/);
    assert.match(rendered, /\/ 20\/12\/2026$/);
  });

  it("leaves unknown placeholders intact and reports them", () => {
    const body = "Olá {{cliente}}, cláusula {{nao_existe}} e {{ outra }}.";
    const rendered = renderClause(body, values);
    assert.match(rendered, /^Olá Ana Souza,/);
    assert.match(rendered, /\{\{nao_existe\}\}/);
    assert.match(rendered, /\{\{ outra \}\}/);
    assert.deepEqual(findUnknownPlaceholders(body), ["nao_existe", "outra"]);
  });

  it("leaves text without placeholders unchanged", () => {
    const body = "Cláusula de confidencialidade, sem campos dinâmicos.";
    assert.equal(renderClause(body, values), body);
    assert.deepEqual(findUnknownPlaceholders(body), []);
  });
});
