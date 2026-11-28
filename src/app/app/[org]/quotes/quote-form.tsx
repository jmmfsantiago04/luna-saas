"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatBRL, parseBRL } from "@/lib/money";
import type { QuoteFormOptions } from "@/lib/quotes";
import { calculateQuoteItemLineTotal, calculateQuoteTotals } from "@/lib/quotes/totals";
import {
  QUOTE_ITEM_DELIVERABLE_MAX,
  QUOTE_ITEM_DELIVERABLES_MAX,
  QUOTE_ITEM_DESCRIPTION_MAX,
  QUOTE_ITEM_DURATION_HOURS_MAX,
  QUOTE_ITEM_DURATION_HOURS_MIN,
  QUOTE_ITEM_NAME_MAX,
  QUOTE_NOTES_MAX,
  QUOTE_TITLE_MAX,
} from "@/lib/quotes/validation";
import type { QuoteFormState, QuoteFormValues, QuoteItemFormValues } from "./actions";

type FormAction = (state: QuoteFormState, formData: FormData) => Promise<QuoteFormState>;

const selectClassName =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

type ItemKey = keyof QuoteItemFormValues;

/** Mesmo padrão do readQuoteForm (actions.ts): item + Chave capitalizada + _índice. */
function itemName(key: ItemKey, index: number) {
  return `item${key.charAt(0).toUpperCase()}${key.slice(1)}_${index}`;
}

function emptyItem(): QuoteItemFormValues {
  return {
    serviceId: "",
    name: "",
    description: "",
    durationHours: "",
    quantity: "1",
    unitPrice: "",
    extraHours: "0",
    extraHourPrice: "",
    plusTravel: "",
    deliverables: "",
  };
}

function centsToInput(cents: number | null): string {
  if (cents === null) return "";
  return formatBRL(cents)
    .replace(/^R\$\s*/u, "")
    .replace(/[\u00a0\u202f]/g, " ")
    .trim();
}

function isChecked(value: string | undefined) {
  return value === "on" || value === "true";
}

function parseWholeNumber(value: string | undefined): number | null {
  const trimmed = (value ?? "").trim();
  if (!/^\d+$/.test(trimmed)) return null;
  return Number(trimmed);
}

function FieldError({ messages }: { messages?: string[] }) {
  if (!messages?.length) return null;
  return <p className="text-sm text-destructive">{messages[0]}</p>;
}

type Preview = {
  totals: ReturnType<typeof calculateQuoteTotals>;
  ignoredItems: number;
  travelInvalid: boolean;
  lineTotals: (number | null)[];
};

function buildPreview(
  items: QuoteItemFormValues[],
  travel: string,
  applyCashDiscount: boolean,
  settings: QuoteFormOptions["settings"],
): Preview {
  const valid: Parameters<typeof calculateQuoteTotals>[0]["items"] = [];
  const lineTotals: (number | null)[] = [];
  let ignoredItems = 0;

  for (const item of items) {
    const unitPriceCents = parseBRL(item.unitPrice ?? "");
    const quantity = parseWholeNumber(item.quantity);
    const extraHours = (item.extraHours ?? "").trim() === "" ? 0 : parseWholeNumber(item.extraHours);
    const extraRaw = (item.extraHourPrice ?? "").trim();
    const extraHourPriceCents = extraRaw === "" ? null : parseBRL(extraRaw);

    if (
      unitPriceCents === null ||
      quantity === null ||
      quantity < 1 ||
      extraHours === null ||
      (extraRaw !== "" && extraHourPriceCents === null)
    ) {
      ignoredItems += 1;
      lineTotals.push(null);
      continue;
    }

    const calcItem = { unitPriceCents, extraHours, extraHourPriceCents, quantity };
    valid.push(calcItem);
    lineTotals.push(calculateQuoteItemLineTotal(calcItem));
  }

  const travelRaw = travel.trim();
  const travelParsed = travelRaw === "" ? 0 : parseBRL(travelRaw);
  const travelInvalid = travelParsed === null;

  const totals = calculateQuoteTotals({
    items: valid,
    travelCents: travelParsed ?? 0,
    applyCashDiscount,
    cashDiscountPercent: settings.cashDiscountPercent,
    reservationPercent: settings.reservationPercent,
  });

  return { totals, ignoredItems, travelInvalid, lineTotals };
}

function TotalsPreview({
  preview,
  applyCashDiscount,
  settings,
}: {
  preview: Preview;
  applyCashDiscount: boolean;
  settings: QuoteFormOptions["settings"];
}) {
  const { totals } = preview;
  const discountApplies = applyCashDiscount && settings.cashDiscountPercent !== null;

  return (
    <section className="space-y-2 rounded-lg border p-4" aria-live="polite">
      <h2 className="text-sm font-medium">Prévia dos valores</h2>
      <dl className="space-y-1 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Subtotal</dt>
          <dd>{formatBRL(totals.subtotalCents)}</dd>
        </div>
        {discountApplies && (
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Desconto à vista ({settings.cashDiscountPercent}%)</dt>
            <dd>− {formatBRL(totals.discountCents)}</dd>
          </div>
        )}
        <div className="flex justify-between gap-4 font-medium">
          <dt>Total</dt>
          <dd>{formatBRL(totals.totalCents)}</dd>
        </div>
        {settings.reservationPercent !== null && totals.reservationCents !== null && (
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Reserva ({settings.reservationPercent}%)</dt>
            <dd>{formatBRL(totals.reservationCents)}</dd>
          </div>
        )}
      </dl>
      {applyCashDiscount && settings.cashDiscountPercent === null && (
        <p className="text-xs text-muted-foreground">
          Não há percentual de desconto à vista nas condições comerciais, então nenhum desconto é aplicado.
        </p>
      )}
      {settings.reservationPercent === null && (
        <p className="text-xs text-muted-foreground">
          Não há percentual de reserva nas condições comerciais, então a reserva não é calculada.
        </p>
      )}
      {preview.ignoredItems > 0 && (
        <p className="text-xs text-muted-foreground">
          {preview.ignoredItems === 1 ? "1 item" : `${preview.ignoredItems} itens`} com valores incompletos ou
          inválidos não entram na prévia.
        </p>
      )}
      {preview.travelInvalid && (
        <p className="text-xs text-muted-foreground">Deslocamento inválido: não entra na prévia.</p>
      )}
      <p className="text-xs text-muted-foreground">
        Prévia: os valores finais são calculados ao salvar, com as condições comerciais atuais.
      </p>
    </section>
  );
}

function QuoteFormBody({
  initial,
  options,
  errors,
  pending,
  submitLabel,
  cancelHref,
  clientsHref,
}: {
  initial: QuoteFormValues;
  options: QuoteFormOptions;
  errors: Record<string, string[] | undefined>;
  pending: boolean;
  submitLabel: string;
  cancelHref: string;
  clientsHref: string;
}) {
  const [items, setItems] = useState<QuoteItemFormValues[]>(
    initial.items.length > 0 ? initial.items : [emptyItem()],
  );
  const [travel, setTravel] = useState(initial.travel ?? "");
  const [applyCashDiscount, setApplyCashDiscount] = useState(isChecked(initial.applyCashDiscount));

  const preview = useMemo(
    () => buildPreview(items, travel, applyCashDiscount, options.settings),
    [items, travel, applyCashDiscount, options.settings],
  );

  function updateItem(index: number, patch: Partial<QuoteItemFormValues>) {
    setItems((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function selectService(index: number, serviceId: string) {
    const service = options.services.find((s) => s.id === serviceId);
    if (!service) {
      updateItem(index, { serviceId: "" });
      return;
    }
    updateItem(index, {
      serviceId: service.id,
      name: service.name,
      description: service.description ?? "",
      durationHours: String(service.durationHours),
      unitPrice: centsToInput(service.priceCents),
      extraHourPrice: centsToInput(service.extraHourPriceCents),
      plusTravel: service.plusTravel ? "on" : "",
      deliverables: service.deliverables.join("\n"),
    });
  }

  function addItem() {
    setItems((current) => [...current, emptyItem()]);
  }

  function removeItem(index: number) {
    setItems((current) => (current.length <= 1 ? current : current.filter((_, i) => i !== index)));
  }

  const itemErrors = errors.items;

  return (
    <>
      <section className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="clientId">Cliente *</Label>
          <select
            id="clientId"
            name="clientId"
            defaultValue={initial.clientId ?? ""}
            aria-invalid={!!errors.clientId}
            className={selectClassName}
          >
            <option value="">Selecione um cliente</option>
            {options.clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.archived ? `${client.name} (arquivado)` : client.name}
              </option>
            ))}
          </select>
          {options.clients.length === 0 && (
            <p className="text-xs text-muted-foreground">
              Nenhum cliente ativo.{" "}
              <Link href={clientsHref} className="underline">
                Cadastre um cliente
              </Link>{" "}
              antes de criar o orçamento.
            </p>
          )}
          <FieldError messages={errors.clientId} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="title">Título</Label>
          <Input
            id="title"
            name="title"
            defaultValue={initial.title}
            maxLength={QUOTE_TITLE_MAX}
            aria-invalid={!!errors.title}
          />
          <FieldError messages={errors.title} />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="eventDate">Data do evento</Label>
            <Input
              id="eventDate"
              name="eventDate"
              type="date"
              defaultValue={initial.eventDate}
              aria-invalid={!!errors.eventDate}
            />
            <FieldError messages={errors.eventDate} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="validUntil">Válido até</Label>
            <Input
              id="validUntil"
              name="validUntil"
              type="date"
              defaultValue={initial.validUntil}
              aria-invalid={!!errors.validUntil}
            />
            <FieldError messages={errors.validUntil} />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="notes">Notas</Label>
          <Textarea
            id="notes"
            name="notes"
            defaultValue={initial.notes}
            rows={3}
            maxLength={QUOTE_NOTES_MAX}
            aria-invalid={!!errors.notes}
          />
          <FieldError messages={errors.notes} />
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold">Itens</h2>
          <Button type="button" variant="outline" size="sm" onClick={addItem}>
            Adicionar item
          </Button>
        </div>

        {options.services.length === 0 && (
          <p className="text-xs text-muted-foreground">
            Nenhum serviço ativo no catálogo: você pode preencher itens avulsos manualmente.
          </p>
        )}

        {items.map((item, index) => {
          const lineTotal = preview.lineTotals[index];
          return (
            <div key={index} className="space-y-4 rounded-lg border p-4">
              <div className="flex items-center justify-between gap-4">
                <p className="text-sm font-medium">Item {index + 1}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={items.length <= 1}
                  onClick={() => removeItem(index)}
                >
                  Remover
                </Button>
              </div>

              <div className="space-y-2">
                <Label htmlFor={itemName("serviceId", index)}>Serviço do catálogo</Label>
                <select
                  id={itemName("serviceId", index)}
                  name={itemName("serviceId", index)}
                  value={item.serviceId ?? ""}
                  onChange={(event) => selectService(index, event.target.value)}
                  className={selectClassName}
                >
                  <option value="">Item avulso (sem serviço)</option>
                  {options.services.map((service) => (
                    <option key={service.id} value={service.id}>
                      {service.name}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-muted-foreground">
                  Ao escolher um serviço, os dados são copiados para este item e você pode ajustá-los.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor={itemName("name", index)}>Nome *</Label>
                <Input
                  id={itemName("name", index)}
                  name={itemName("name", index)}
                  value={item.name ?? ""}
                  onChange={(event) => updateItem(index, { name: event.target.value })}
                  maxLength={QUOTE_ITEM_NAME_MAX}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor={itemName("description", index)}>Descrição</Label>
                <Textarea
                  id={itemName("description", index)}
                  name={itemName("description", index)}
                  value={item.description ?? ""}
                  onChange={(event) => updateItem(index, { description: event.target.value })}
                  rows={2}
                  maxLength={QUOTE_ITEM_DESCRIPTION_MAX}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-2">
                  <Label htmlFor={itemName("durationHours", index)}>Duração (horas)</Label>
                  <Input
                    id={itemName("durationHours", index)}
                    name={itemName("durationHours", index)}
                    type="number"
                    min={QUOTE_ITEM_DURATION_HOURS_MIN}
                    max={QUOTE_ITEM_DURATION_HOURS_MAX}
                    step={1}
                    value={item.durationHours ?? ""}
                    onChange={(event) => updateItem(index, { durationHours: event.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={itemName("quantity", index)}>Quantidade *</Label>
                  <Input
                    id={itemName("quantity", index)}
                    name={itemName("quantity", index)}
                    type="number"
                    min={1}
                    step={1}
                    value={item.quantity ?? ""}
                    onChange={(event) => updateItem(index, { quantity: event.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={itemName("unitPrice", index)}>Preço unitário *</Label>
                  <Input
                    id={itemName("unitPrice", index)}
                    name={itemName("unitPrice", index)}
                    placeholder="1.500,00"
                    inputMode="decimal"
                    value={item.unitPrice ?? ""}
                    onChange={(event) => updateItem(index, { unitPrice: event.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={itemName("extraHours", index)}>Horas extras</Label>
                  <Input
                    id={itemName("extraHours", index)}
                    name={itemName("extraHours", index)}
                    type="number"
                    min={0}
                    step={1}
                    value={item.extraHours ?? ""}
                    onChange={(event) => updateItem(index, { extraHours: event.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-2 sm:max-w-xs">
                <Label htmlFor={itemName("extraHourPrice", index)}>Valor da hora extra</Label>
                <Input
                  id={itemName("extraHourPrice", index)}
                  name={itemName("extraHourPrice", index)}
                  placeholder="300,00"
                  inputMode="decimal"
                  value={item.extraHourPrice ?? ""}
                  onChange={(event) => updateItem(index, { extraHourPrice: event.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor={itemName("deliverables", index)}>Entregas</Label>
                <Textarea
                  id={itemName("deliverables", index)}
                  name={itemName("deliverables", index)}
                  value={item.deliverables ?? ""}
                  onChange={(event) => updateItem(index, { deliverables: event.target.value })}
                  rows={3}
                  maxLength={QUOTE_ITEM_DELIVERABLES_MAX * (QUOTE_ITEM_DELIVERABLE_MAX + 1)}
                />
                <p className="text-xs text-muted-foreground">
                  Uma entrega por linha. Máximo de {QUOTE_ITEM_DELIVERABLES_MAX} linhas.
                </p>
              </div>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name={itemName("plusTravel", index)}
                  value="on"
                  checked={isChecked(item.plusTravel)}
                  onChange={(event) => updateItem(index, { plusTravel: event.target.checked ? "on" : "" })}
                  className="size-4 accent-primary"
                />
                + deslocamento
              </label>

              {lineTotal !== null && lineTotal !== undefined && (
                <p className="text-sm text-muted-foreground">Total do item: {formatBRL(lineTotal)}</p>
              )}
            </div>
          );
        })}

        <FieldError messages={itemErrors} />
        <p className="text-xs text-muted-foreground">Use o formato brasileiro, ex.: 1.500,00.</p>
      </section>

      <section className="space-y-5">
        <div className="space-y-2 sm:max-w-xs">
          <Label htmlFor="travel">Deslocamento (valor)</Label>
          <Input
            id="travel"
            name="travel"
            placeholder="200,00"
            inputMode="decimal"
            value={travel}
            onChange={(event) => setTravel(event.target.value)}
            aria-invalid={!!errors.travel}
          />
          <FieldError messages={errors.travel} />
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="applyCashDiscount"
            value="on"
            checked={applyCashDiscount}
            onChange={(event) => setApplyCashDiscount(event.target.checked)}
            className="size-4 accent-primary"
          />
          Aplicar desconto à vista
        </label>
        <FieldError messages={errors.applyCashDiscount} />
      </section>

      <TotalsPreview preview={preview} applyCashDiscount={applyCashDiscount} settings={options.settings} />

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando..." : submitLabel}
        </Button>
        <Button variant="outline" nativeButton={false} render={<Link href={cancelHref} />}>
          Cancelar
        </Button>
      </div>
    </>
  );
}

export function QuoteForm({
  action,
  options,
  initial,
  submitLabel = "Salvar orçamento",
  cancelHref,
  clientsHref,
}: {
  action: FormAction;
  options: QuoteFormOptions;
  initial?: QuoteFormValues;
  submitLabel?: string;
  cancelHref: string;
  clientsHref: string;
}) {
  const [state, formAction, pending] = useActionState<QuoteFormState, FormData>(action, {});
  const values: QuoteFormValues = state.values ?? initial ?? { items: [emptyItem()] };
  const errors = state.fieldErrors ?? {};
  // key muda a cada resposta com erro, para os campos voltarem preenchidos.
  const bodyKey = state.values ? JSON.stringify(state.values) : "initial";

  return (
    <form action={formAction} className="space-y-6" noValidate>
      {state.error && !Object.keys(errors).length && (
        <p className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">{state.error}</p>
      )}
      <QuoteFormBody
        key={bodyKey}
        initial={values}
        options={options}
        errors={errors}
        pending={pending}
        submitLabel={submitLabel}
        cancelHref={cancelHref}
        clientsHref={clientsHref}
      />
    </form>
  );
}
