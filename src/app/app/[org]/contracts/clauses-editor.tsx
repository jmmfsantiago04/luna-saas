"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CONTRACT_PLACEHOLDERS, findUnknownPlaceholders } from "@/lib/contracts/placeholders";
import {
  CONTRACT_CLAUSE_BODY_MAX,
  CONTRACT_CLAUSE_TITLE_MAX,
  CONTRACT_CLAUSES_MAX,
} from "@/lib/contracts/validation";
import type { ContractClauseFormValues } from "./actions";

type Row = { id: number; title: string; body: string };

const PLACEHOLDER_HELP: Record<(typeof CONTRACT_PLACEHOLDERS)[number], string> = {
  cliente: "nome do cliente",
  valor_total: "valor total do orçamento",
  data_evento: "data do evento",
};

/** Mesmos nomes que o readClausesForm (actions.ts) lê: clauseTitle_N / clauseBody_N, na ordem da tela. */
function titleName(index: number) {
  return `clauseTitle_${index}`;
}
function bodyName(index: number) {
  return `clauseBody_${index}`;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-sm text-destructive">{message}</p>;
}

export function PlaceholderHint() {
  return (
    <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
      <p>
        No texto das cláusulas você pode usar estes campos, que são preenchidos com os dados do orçamento ao criar o
        contrato:
      </p>
      <ul className="mt-2 space-y-1">
        {CONTRACT_PLACEHOLDERS.map((key) => (
          <li key={key}>
            <code className="rounded bg-muted px-1 py-0.5 text-foreground">{`{{${key}}}`}</code> —{" "}
            {PLACEHOLDER_HELP[key]}
          </li>
        ))}
      </ul>
      <p className="mt-2">Outros textos entre chaves duplas não são aceitos.</p>
    </div>
  );
}

function titleProblem(row: Row, showRequired: boolean): string | undefined {
  const title = row.title.trim();
  if (title.length === 0) return showRequired ? "Título é obrigatório" : undefined;
  if (title.length > CONTRACT_CLAUSE_TITLE_MAX) {
    return `Título deve ter no máximo ${CONTRACT_CLAUSE_TITLE_MAX} caracteres`;
  }
  return undefined;
}

function bodyProblems(row: Row, showRequired: boolean): string[] {
  const body = row.body.trim();
  const problems: string[] = [];
  if (body.length === 0) {
    if (showRequired) problems.push("Texto é obrigatório");
    return problems;
  }
  if (body.length > CONTRACT_CLAUSE_BODY_MAX) {
    problems.push(`Texto deve ter no máximo ${CONTRACT_CLAUSE_BODY_MAX} caracteres`);
  }
  for (const key of findUnknownPlaceholders(body)) {
    problems.push(`Placeholder desconhecido: {{${key}}}`);
  }
  return problems;
}

export function ClausesEditor({
  initial,
  errors,
}: {
  initial: ContractClauseFormValues[];
  /** Mensagens que o servidor devolveu para "clauses". */
  errors?: string[];
}) {
  const [rows, setRows] = useState<Row[]>(() => {
    const source = initial.length > 0 ? initial : [{}];
    return source.map((clause, index) => ({
      id: index,
      title: clause.title ?? "",
      body: clause.body ?? "",
    }));
  });
  const [nextId, setNextId] = useState(() => Math.max(initial.length, 1));

  // Depois de um envio com erro, o formulário volta preenchido e mostramos os campos obrigatórios vazios.
  const showRequired = (errors?.length ?? 0) > 0;

  function update(id: number, patch: Partial<Omit<Row, "id">>) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function add() {
    setRows((current) =>
      current.length >= CONTRACT_CLAUSES_MAX ? current : [...current, { id: nextId, title: "", body: "" }],
    );
    setNextId((value) => value + 1);
  }

  function remove(id: number) {
    setRows((current) => (current.length <= 1 ? current : current.filter((row) => row.id !== id)));
  }

  function move(index: number, delta: -1 | 1) {
    setRows((current) => {
      const target = index + delta;
      if (target < 0 || target >= current.length) return current;
      const copy = [...current];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved!);
      return copy;
    });
  }

  const anyRowProblem = rows.some(
    (row) => titleProblem(row, showRequired) !== undefined || bodyProblems(row, showRequired).length > 0,
  );
  const uniqueServerErrors = [...new Set(errors ?? [])];

  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-sm font-medium">Cláusulas</h2>
        <p className="text-sm text-muted-foreground">
          As cláusulas aparecem numeradas, na ordem abaixo. Use as setas para mudar a ordem.
        </p>
      </div>

      <PlaceholderHint />

      {uniqueServerErrors.length > 0 && !anyRowProblem && (
        <ul className="space-y-1 rounded-md border border-destructive/40 p-3 text-sm text-destructive">
          {uniqueServerErrors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}

      <ol className="space-y-4">
        {rows.map((row, index) => {
          const titleError = titleProblem(row, showRequired);
          const bodyErrors = bodyProblems(row, showRequired);
          return (
            <li key={row.id} className="space-y-3 rounded-lg border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-medium">Cláusula {index + 1}</h3>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                    aria-label={`Subir cláusula ${index + 1}`}
                  >
                    ↑ Subir
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={index === rows.length - 1}
                    onClick={() => move(index, 1)}
                    aria-label={`Descer cláusula ${index + 1}`}
                  >
                    ↓ Descer
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={rows.length <= 1}
                    onClick={() => remove(row.id)}
                    aria-label={`Remover cláusula ${index + 1}`}
                  >
                    Remover
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor={titleName(index)}>Título *</Label>
                <Input
                  id={titleName(index)}
                  name={titleName(index)}
                  value={row.title}
                  onChange={(event) => update(row.id, { title: event.target.value })}
                  maxLength={CONTRACT_CLAUSE_TITLE_MAX}
                  aria-invalid={!!titleError}
                />
                <FieldError message={titleError} />
              </div>

              <div className="space-y-2">
                <Label htmlFor={bodyName(index)}>Texto *</Label>
                <Textarea
                  id={bodyName(index)}
                  name={bodyName(index)}
                  value={row.body}
                  onChange={(event) => update(row.id, { body: event.target.value })}
                  rows={5}
                  aria-invalid={bodyErrors.length > 0}
                />
                {bodyErrors.map((message) => (
                  <FieldError key={message} message={message} />
                ))}
              </div>
            </li>
          );
        })}
      </ol>

      <Button type="button" variant="outline" disabled={rows.length >= CONTRACT_CLAUSES_MAX} onClick={add}>
        Adicionar cláusula
      </Button>
      {rows.length >= CONTRACT_CLAUSES_MAX && (
        <p className="text-xs text-muted-foreground">Máximo de {CONTRACT_CLAUSES_MAX} cláusulas.</p>
      )}
    </section>
  );
}
