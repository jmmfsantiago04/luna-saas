"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CONTRACT_TEMPLATE_NAME_MAX } from "@/lib/contracts/validation";
import type { TemplateFormState, TemplateFormValues } from "../actions";
import { ClausesEditor } from "../clauses-editor";

type FormAction = (state: TemplateFormState, formData: FormData) => Promise<TemplateFormState>;

/** Estado inicial único: o saveTemplateAction devolve {} em caso de sucesso, então comparamos a referência. */
const INITIAL_STATE: TemplateFormState = {};

function FieldError({ messages }: { messages?: string[] }) {
  if (!messages?.length) return null;
  return <p className="text-sm text-destructive">{messages[0]}</p>;
}

export function TemplateForm({
  action,
  initial,
  cancelHref,
}: {
  action: FormAction;
  initial: TemplateFormValues;
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState<TemplateFormState, FormData>(action, INITIAL_STATE);
  const values: TemplateFormValues = state.values ?? initial;
  const errors = state.fieldErrors ?? {};
  const saved = state !== INITIAL_STATE && !state.error && !state.fieldErrors;
  // key muda a cada resposta com erro, para os campos voltarem preenchidos.
  const bodyKey = state.values ? JSON.stringify(state.values) : "initial";

  return (
    <form action={formAction} className="space-y-6" noValidate>
      {state.error && !Object.keys(errors).length && (
        <p className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">{state.error}</p>
      )}
      {saved && (
        <p role="status" className="rounded-md border p-3 text-sm">
          Modelo salvo. Ele será usado nos próximos contratos criados; contratos já criados não mudam.
        </p>
      )}

      <div key={bodyKey} className="space-y-6">
        <div className="space-y-2">
          <Label htmlFor="name">Nome do modelo *</Label>
          <Input
            id="name"
            name="name"
            defaultValue={values.name}
            maxLength={CONTRACT_TEMPLATE_NAME_MAX}
            aria-invalid={!!errors.name}
          />
          <FieldError messages={errors.name} />
        </div>

        <ClausesEditor initial={values.clauses} errors={errors.clauses} />
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando..." : "Salvar modelo"}
        </Button>
        <Button variant="outline" nativeButton={false} render={<Link href={cancelHref} />}>
          Voltar
        </Button>
      </div>
    </form>
  );
}
