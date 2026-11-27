"use client";

import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LOOKUP_NAME_MAX } from "@/lib/clients/lookup-validation";
import type { LookupFormState } from "../actions";

type LookupItem = { id: string; name: string };

type CreateLookupAction = (state: LookupFormState, formData: FormData) => Promise<LookupFormState>;
type ArchiveLookupAction = (id: string) => Promise<unknown>;

function FieldError({ messages }: { messages?: string[] }) {
  if (!messages?.length) return null;
  return <p className="text-sm text-destructive">{messages[0]}</p>;
}

function ArchiveItemButton({ action, id }: { action: ArchiveLookupAction; id: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() => startTransition(async () => { await action(id); })}
    >
      {pending ? "Arquivando..." : "Arquivar"}
    </Button>
  );
}

export function LookupCard({
  title,
  inputId,
  emptyHint,
  items,
  createAction,
  archiveAction,
}: {
  title: string;
  inputId: string;
  emptyHint: string;
  items: LookupItem[];
  createAction: CreateLookupAction;
  archiveAction: ArchiveLookupAction;
}) {
  const [state, formAction, pending] = useActionState<LookupFormState, FormData>(createAction, {});
  const [formInstance, setFormInstance] = useState(0);
  const [clearedOk, setClearedOk] = useState(false);

  if (state.ok && !clearedOk) {
    setClearedOk(true);
    setFormInstance((n) => n + 1);
  } else if (!state.ok && clearedOk) {
    setClearedOk(false);
  }

  const values = state.ok ? { name: "" } : (state.values ?? { name: "" });
  const errors = state.fieldErrors ?? {};

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>
          {items.length === 0 ? emptyHint : `${items.length} ${items.length === 1 ? "item ativo" : "itens ativos"}.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <form key={formInstance} action={formAction} className="space-y-3" noValidate>
          {state.error && !errors.name && (
            <p className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">{state.error}</p>
          )}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1 space-y-2">
              <Label htmlFor={inputId}>Nome</Label>
              <Input
                id={inputId}
                name="name"
                defaultValue={values.name}
                maxLength={LOOKUP_NAME_MAX}
                aria-invalid={!!errors.name}
              />
              <FieldError messages={errors.name} />
            </div>
            <Button type="submit" disabled={pending}>
              {pending ? "Adicionando..." : "Adicionar"}
            </Button>
          </div>
        </form>

        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum item cadastrado ainda. {emptyHint}</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="min-w-0 truncate text-sm">{item.name}</span>
                <ArchiveItemButton action={archiveAction} id={item.id} />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
