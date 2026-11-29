"use client";

import { useState, useTransition } from "react";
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
import { Label } from "@/components/ui/label";
import { canCancel, canMarkPaid, canUndoPaid, type ReceivableStatus } from "@/lib/finance/status";
import { RECEIVABLE_PAYMENT_METHODS } from "@/lib/finance/validation";
import { formatBRL } from "@/lib/money";
import {
  cancelReceivableAction,
  markReceivablePaidAction,
  undoReceivablePaidAction,
  updateReceivableDueDateAction,
  type ReceivableActionRefs,
  type ReceivableActionState,
} from "./actions";
import { PAYMENT_METHOD_LABELS } from "./format";

type ActionResult = ReceivableActionState | void;

function ConfirmDialog({
  open,
  onOpenChange,
  triggerLabel,
  title,
  description,
  confirmLabel,
  pendingLabel,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  triggerLabel: string;
  title: string;
  description: string;
  confirmLabel: string;
  pendingLabel: string;
  pending: boolean;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={<Button size="sm" variant="outline" />}>{triggerLabel}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Voltar</DialogClose>
          <Button variant="destructive" disabled={pending} onClick={onConfirm}>
            {pending ? pendingLabel : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ReceivableActions({
  slug,
  receivableId,
  status,
  dueDate,
  label,
  amountCents,
  clientId,
  contractId,
}: {
  slug: string;
  receivableId: string;
  status: ReceivableStatus;
  dueDate: string;
  label: string;
  amountCents: number;
  clientId: string;
  contractId: string;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [paidOpen, setPaidOpen] = useState(false);
  const [dueDateOpen, setDueDateOpen] = useState(false);
  const [undoOpen, setUndoOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  const refs: ReceivableActionRefs = { clientId, contractId };
  const amountLabel = formatBRL(amountCents);

  function run(action: () => Promise<ActionResult>, onSuccess?: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result && result.ok === false) {
        setError(result.error ?? "Não foi possível concluir a ação.");
        return;
      }
      onSuccess?.();
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {canMarkPaid(status) && (
          <Dialog open={paidOpen} onOpenChange={setPaidOpen}>
            <DialogTrigger render={<Button size="sm" />}>Marcar como paga</DialogTrigger>
            <DialogContent>
              <form
                className="space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  const formData = new FormData(event.currentTarget);
                  run(
                    () => markReceivablePaidAction(slug, receivableId, formData, refs),
                    () => setPaidOpen(false),
                  );
                }}
              >
                <DialogHeader>
                  <DialogTitle>Marcar {label} como paga?</DialogTitle>
                  <DialogDescription>
                    Confirma o recebimento de {amountLabel}. A forma de pagamento é opcional.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-1.5">
                  <Label htmlFor={`paymentMethod-${receivableId}`}>Forma de pagamento</Label>
                  <select
                    id={`paymentMethod-${receivableId}`}
                    name="paymentMethod"
                    className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                    defaultValue=""
                  >
                    <option value="">Não informar</option>
                    {RECEIVABLE_PAYMENT_METHODS.map((method) => (
                      <option key={method} value={method}>
                        {PAYMENT_METHOD_LABELS[method]}
                      </option>
                    ))}
                  </select>
                </div>
                <DialogFooter>
                  <DialogClose render={<Button type="button" variant="outline" />}>Voltar</DialogClose>
                  <Button type="submit" disabled={pending}>
                    {pending ? "Salvando..." : "Confirmar pagamento"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        )}

        {canMarkPaid(status) && (
          <Dialog open={dueDateOpen} onOpenChange={setDueDateOpen}>
            <DialogTrigger render={<Button size="sm" variant="outline" />}>Alterar vencimento</DialogTrigger>
            <DialogContent>
              <form
                className="space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  const formData = new FormData(event.currentTarget);
                  run(
                    () => updateReceivableDueDateAction(slug, receivableId, formData, refs),
                    () => setDueDateOpen(false),
                  );
                }}
              >
                <DialogHeader>
                  <DialogTitle>Alterar vencimento de {label}?</DialogTitle>
                  <DialogDescription>Só é possível alterar o vencimento de uma parcela pendente.</DialogDescription>
                </DialogHeader>
                <div className="space-y-1.5">
                  <Label htmlFor={`dueDate-${receivableId}`}>Vencimento</Label>
                  <input
                    id={`dueDate-${receivableId}`}
                    type="date"
                    name="dueDate"
                    required
                    defaultValue={dueDate}
                    className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                  />
                </div>
                <DialogFooter>
                  <DialogClose render={<Button type="button" variant="outline" />}>Voltar</DialogClose>
                  <Button type="submit" disabled={pending}>
                    {pending ? "Salvando..." : "Salvar vencimento"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        )}

        {canUndoPaid(status) && (
          <ConfirmDialog
            open={undoOpen}
            onOpenChange={setUndoOpen}
            triggerLabel="Desfazer baixa"
            title={`Desfazer a baixa de ${label}?`}
            description={`A parcela de ${amountLabel} volta a pendente. A data e a forma de pagamento são limpas.`}
            confirmLabel="Desfazer baixa"
            pendingLabel="Desfazendo..."
            pending={pending}
            onConfirm={() =>
              run(
                () => undoReceivablePaidAction(slug, receivableId, refs),
                () => setUndoOpen(false),
              )
            }
          />
        )}

        {canCancel(status) && (
          <ConfirmDialog
            open={cancelOpen}
            onOpenChange={setCancelOpen}
            triggerLabel="Cancelar"
            title={`Cancelar a parcela ${label}?`}
            description={`A parcela de ${amountLabel} é cancelada e não volta a pendente. Nada é apagado.`}
            confirmLabel="Cancelar parcela"
            pendingLabel="Cancelando..."
            pending={pending}
            onConfirm={() =>
              run(
                () => cancelReceivableAction(slug, receivableId, refs),
                () => setCancelOpen(false),
              )
            }
          />
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
