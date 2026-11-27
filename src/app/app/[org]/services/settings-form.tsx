"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  SETTINGS_DAYS_MIN,
  SETTINGS_NOTES_MAX,
  SETTINGS_PERCENT_MAX,
  SETTINGS_PERCENT_MIN,
} from "@/lib/services/settings-validation";
import type { SettingsFormKey, SettingsFormState, SettingsFormValues } from "./actions";

type FormAction = (state: SettingsFormState, formData: FormData) => Promise<SettingsFormState>;

function FieldError({ messages }: { messages?: string[] }) {
  if (!messages?.length) return null;
  return <p className="text-sm text-destructive">{messages[0]}</p>;
}

function NumberField({
  name,
  label,
  values,
  errors,
  min,
  max,
}: {
  name: SettingsFormKey;
  label: string;
  values: SettingsFormValues;
  errors: Record<string, string[] | undefined>;
  min: number;
  max?: number;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>{label}</Label>
      <Input
        id={name}
        name={name}
        type="number"
        inputMode="numeric"
        defaultValue={values[name]}
        min={min}
        max={max}
        step={1}
        placeholder="Não configurado"
        aria-invalid={!!errors[name]}
      />
      <FieldError messages={errors[name]} />
    </div>
  );
}

export function SettingsForm({
  action,
  initial = {},
  cancelHref,
}: {
  action: FormAction;
  initial?: SettingsFormValues;
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState<SettingsFormState, FormData>(action, {});
  const v = state.values ?? initial;
  const e = state.fieldErrors ?? {};
  // key muda a cada resposta com values, para os defaultValue voltarem preenchidos após erro.
  const formKey = state.values ? JSON.stringify(state.values) : "initial";

  return (
    <form key={formKey} action={formAction} className="space-y-6" noValidate>
      {state.error && !Object.keys(e).length && (
        <p className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">{state.error}</p>
      )}
      {state.ok && state.message && (
        <p className="rounded-md border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">{state.message}</p>
      )}

      <section className="space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <NumberField
            values={v}
            errors={e}
            name="reservationPercent"
            label="Reserva (%)"
            min={SETTINGS_PERCENT_MIN}
            max={SETTINGS_PERCENT_MAX}
          />
          <NumberField
            values={v}
            errors={e}
            name="cashDiscountPercent"
            label="Desconto à vista (%)"
            min={SETTINGS_PERCENT_MIN}
            max={SETTINGS_PERCENT_MAX}
          />
          <NumberField
            values={v}
            errors={e}
            name="storiesDeliveryDays"
            label="Prazo stories (dias)"
            min={SETTINGS_DAYS_MIN}
          />
          <NumberField
            values={v}
            errors={e}
            name="galleryDeliveryDays"
            label="Prazo galeria (dias)"
            min={SETTINGS_DAYS_MIN}
          />
          <NumberField
            values={v}
            errors={e}
            name="alignmentDaysBefore"
            label="Alinhamento (dias antes)"
            min={SETTINGS_DAYS_MIN}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="notes">Observações</Label>
          <Textarea
            id="notes"
            name="notes"
            defaultValue={v.notes}
            maxLength={SETTINGS_NOTES_MAX}
            rows={4}
            placeholder="Não configurado"
            aria-invalid={!!e.notes}
          />
          <FieldError messages={e.notes} />
        </div>
      </section>

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando..." : "Salvar"}
        </Button>
        <Button variant="outline" nativeButton={false} render={<Link href={cancelHref} />}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
