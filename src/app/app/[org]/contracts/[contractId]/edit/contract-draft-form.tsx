"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CONTRACT_NOTES_MAX, CONTRACT_TITLE_MAX } from "@/lib/contracts/validation";
import type { ContractDraftFormState, ContractDraftFormValues } from "../../actions";
import { ClausesEditor } from "../../clauses-editor";

type FormAction = (state: ContractDraftFormState, formData: FormData) => Promise<ContractDraftFormState>;

function FieldError({ messages }: { messages?: string[] }) {
  if (!messages?.length) return null;
  return <p className="text-sm text-destructive">{messages[0]}</p>;
}

export function ContractDraftForm({
  action,
  initial,
  cancelHref,
}: {
  action: FormAction;
  initial: ContractDraftFormValues;
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState<ContractDraftFormState, FormData>(action, {});
  const values: ContractDraftFormValues = state.values ?? initial;
  const errors = state.fieldErrors ?? {};
  // key muda a cada resposta com erro, para os campos voltarem preenchidos.
  const bodyKey = state.values ? JSON.stringify(state.values) : "initial";

  return (
    <form action={formAction} className="space-y-6" noValidate>
      {state.error && !Object.keys(errors).length && (
        <p className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">{state.error}</p>
      )}

      <div key={bodyKey} className="space-y-6">
        <div className="space-y-2">
          <Label htmlFor="title">Título</Label>
          <Input
            id="title"
            name="title"
            defaultValue={values.title}
            maxLength={CONTRACT_TITLE_MAX}
            aria-invalid={!!errors.title}
          />
          <FieldError messages={errors.title} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="notes">Notas</Label>
          <Textarea
            id="notes"
            name="notes"
            defaultValue={values.notes}
            rows={3}
            maxLength={CONTRACT_NOTES_MAX}
            aria-invalid={!!errors.notes}
          />
          <FieldError messages={errors.notes} />
        </div>

        <ClausesEditor initial={values.clauses} errors={errors.clauses} />
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando..." : "Salvar rascunho"}
        </Button>
        <Button variant="outline" nativeButton={false} render={<Link href={cancelHref} />}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
