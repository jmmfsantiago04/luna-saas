"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  SERVICE_DELIVERABLE_MAX,
  SERVICE_DELIVERABLES_MAX,
  SERVICE_DESCRIPTION_MAX,
  SERVICE_DURATION_HOURS_MAX,
  SERVICE_DURATION_HOURS_MIN,
  SERVICE_NAME_MAX,
} from "@/lib/services/validation";
import type { ServiceFormKey, ServiceFormState, ServiceFormValues } from "./actions";

type FormAction = (state: ServiceFormState, formData: FormData) => Promise<ServiceFormState>;

function FieldError({ messages }: { messages?: string[] }) {
  if (!messages?.length) return null;
  return <p className="text-sm text-destructive">{messages[0]}</p>;
}

function TextField({
  name,
  label,
  values,
  errors,
  type = "text",
  max,
  min,
  step,
  placeholder,
  required,
  inputMode,
}: {
  name: ServiceFormKey;
  label: string;
  values: ServiceFormValues;
  errors: Record<string, string[] | undefined>;
  type?: string;
  max?: number;
  min?: number;
  step?: number;
  placeholder?: string;
  required?: boolean;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>
        {label}
        {required ? " *" : ""}
      </Label>
      <Input
        id={name}
        name={name}
        type={type}
        defaultValue={values[name]}
        maxLength={type === "number" ? undefined : max}
        max={type === "number" ? max : undefined}
        min={min}
        step={step}
        placeholder={placeholder}
        aria-invalid={!!errors[name]}
        required={required}
        inputMode={inputMode}
      />
      <FieldError messages={errors[name]} />
    </div>
  );
}

export function ServiceForm({
  action,
  initial = {},
  submitLabel = "Salvar serviço",
  cancelHref,
}: {
  action: FormAction;
  initial?: ServiceFormValues;
  submitLabel?: string;
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState<ServiceFormState, FormData>(action, {});
  const v = state.values ?? initial;
  const e = state.fieldErrors ?? {};
  // key muda a cada resposta, para os defaultValue voltarem preenchidos após erro.
  const formKey = state.values ? JSON.stringify(state.values) : "initial";
  const plusTravelOn = v.plusTravel === "on" || v.plusTravel === "true";

  return (
    <form key={formKey} action={formAction} className="space-y-6" noValidate>
      {state.error && !Object.keys(e).length && (
        <p className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">{state.error}</p>
      )}

      <section className="space-y-5">
        <TextField values={v} errors={e} name="name" label="Nome" max={SERVICE_NAME_MAX} required />

        <div className="space-y-2">
          <Label htmlFor="description">Descrição</Label>
          <Textarea
            id="description"
            name="description"
            defaultValue={v.description}
            maxLength={SERVICE_DESCRIPTION_MAX}
            rows={3}
            aria-invalid={!!e.description}
          />
          <FieldError messages={e.description} />
        </div>

        <div className="grid gap-5 sm:grid-cols-3">
          <TextField
            values={v}
            errors={e}
            name="durationHours"
            label="Duração (horas)"
            type="number"
            min={SERVICE_DURATION_HOURS_MIN}
            max={SERVICE_DURATION_HOURS_MAX}
            step={1}
            required
          />
          <TextField
            values={v}
            errors={e}
            name="price"
            label="Preço"
            placeholder="1.500,00"
            inputMode="decimal"
            required
          />
          <TextField
            values={v}
            errors={e}
            name="extraHourPrice"
            label="Valor da hora extra"
            placeholder="300,00"
            inputMode="decimal"
          />
        </div>
        <p className="-mt-3 text-xs text-muted-foreground">Use o formato brasileiro, ex.: 1.500,00.</p>

        <div className="space-y-2">
          <Label htmlFor="deliverables">Entregas</Label>
          <Textarea
            id="deliverables"
            name="deliverables"
            defaultValue={v.deliverables}
            rows={5}
            aria-invalid={!!e.deliverables}
            maxLength={SERVICE_DELIVERABLES_MAX * (SERVICE_DELIVERABLE_MAX + 1)}
          />
          <p className="text-xs text-muted-foreground">Uma entrega por linha. Máximo de {SERVICE_DELIVERABLES_MAX} linhas.</p>
          <FieldError messages={e.deliverables} />
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="plusTravel"
            value="on"
            defaultChecked={plusTravelOn}
            className="size-4 accent-primary"
          />
          + deslocamento
        </label>
        <FieldError messages={e.plusTravel} />
      </section>

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando..." : submitLabel}
        </Button>
        <Button variant="outline" nativeButton={false} render={<Link href={cancelHref} />}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
