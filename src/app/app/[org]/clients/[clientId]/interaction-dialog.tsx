"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { InteractionFormState, InteractionFormValues } from "../actions";
import { createClientInteractionAction } from "../actions";
import { INTERACTION_CONTENT_MAX, INTERACTION_TYPES } from "@/lib/clients/interaction-validation";
import { toBahiaDateTimeLocal } from "@/lib/dates";
import { INTERACTION_TYPE_LABEL } from "./interaction-timeline";

function FieldError({ messages }: { messages?: string[] }) {
  if (!messages?.length) return null;
  return <p className="text-sm text-destructive">{messages[0]}</p>;
}

function defaultValues(state: InteractionFormState): InteractionFormValues {
  if (state.ok || !state.values) {
    return { type: "note", content: "", occurredAt: toBahiaDateTimeLocal() };
  }
  return state.values;
}

export function InteractionDialog({ slug, clientId }: { slug: string; clientId: string }) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<InteractionFormState, FormData>(
    createClientInteractionAction.bind(null, slug, clientId),
    {},
  );
  const v = defaultValues(state);
  const e = state.fieldErrors ?? {};
  const formKey = state.ok ? "ok" : state.values ? JSON.stringify(state.values) : "initial";

  // Fecha o diálogo no render quando a action retorna ok (evita setState no useEffect).
  if (state.ok && open) setOpen(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>Registrar interação</DialogTrigger>
      <DialogContent>
        <form key={formKey} action={formAction} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>Nova interação</DialogTitle>
            <DialogDescription>
              Registre uma nota, ligação, reunião ou conversa no WhatsApp.
            </DialogDescription>
          </DialogHeader>

          {state.error && !Object.keys(e).length && (
            <p className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">
              {state.error}
            </p>
          )}

          <div className="space-y-2">
            <Label htmlFor="type">Tipo</Label>
            <select
              id="type"
              name="type"
              defaultValue={v.type || "note"}
              aria-invalid={!!e.type}
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive"
            >
              {INTERACTION_TYPES.map((type) => (
                <option key={type} value={type}>
                  {INTERACTION_TYPE_LABEL[type]}
                </option>
              ))}
            </select>
            <FieldError messages={e.type} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="content">Conteúdo</Label>
            <Textarea
              id="content"
              name="content"
              defaultValue={v.content}
              maxLength={INTERACTION_CONTENT_MAX}
              rows={4}
              aria-invalid={!!e.content}
              required
            />
            <FieldError messages={e.content} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="occurredAt">Data e hora</Label>
            <Input
              id="occurredAt"
              name="occurredAt"
              type="datetime-local"
              defaultValue={v.occurredAt}
              aria-invalid={!!e.occurredAt}
              required
            />
            <FieldError messages={e.occurredAt} />
          </div>

          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancelar</DialogClose>
            <Button type="submit" disabled={pending}>
              {pending ? "Salvando…" : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
