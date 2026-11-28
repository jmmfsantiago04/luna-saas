"use client";

import Link from "next/link";
import { useState, useTransition, type ReactNode } from "react";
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
import {
  archiveContractAction,
  cancelContractAction,
  markContractSignedAction,
  restoreContractAction,
  sendContractAction,
  type ContractStatusActionState,
} from "./actions";
import type { ContractStatusValue } from "./format";

type ActionResult = ContractStatusActionState | void;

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

export function ContractActions({
  slug,
  contractId,
  status,
  archived,
  label,
  children,
}: {
  slug: string;
  contractId: string;
  status: ContractStatusValue;
  archived: boolean;
  /** Ex.: "Nº 3" — usado no texto dos diálogos. */
  label: string;
  /** Always-visible actions (e.g. Baixar PDF), shown for every status. */
  children?: ReactNode;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);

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

  const canCancel = !archived && (status === "draft" || status === "sent");
  const canArchive = !archived && (status === "draft" || status === "cancelled");

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {children}
        {archived ? (
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => run(() => restoreContractAction(slug, contractId))}
          >
            {pending ? "Restaurando..." : "Restaurar"}
          </Button>
        ) : (
          <>
            {status === "draft" && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  nativeButton={false}
                  render={<Link href={`/app/${slug}/contracts/${contractId}/edit`} />}
                >
                  Editar
                </Button>
                <Button
                  size="sm"
                  disabled={pending}
                  onClick={() => run(() => sendContractAction(slug, contractId))}
                >
                  Enviar
                </Button>
              </>
            )}
            {status === "sent" && (
              <Button
                size="sm"
                disabled={pending}
                onClick={() => run(() => markContractSignedAction(slug, contractId))}
              >
                Marcar como assinado
              </Button>
            )}
            {canCancel && (
              <ConfirmDialog
                open={cancelOpen}
                onOpenChange={setCancelOpen}
                triggerLabel="Cancelar"
                title={`Cancelar contrato ${label}?`}
                description="O contrato fica cancelado e não pode ser reativado. Nada é apagado: ele continua visível no histórico."
                confirmLabel="Cancelar contrato"
                pendingLabel="Cancelando..."
                pending={pending}
                onConfirm={() =>
                  run(
                    () => cancelContractAction(slug, contractId),
                    () => setCancelOpen(false),
                  )
                }
              />
            )}
            {canArchive && (
              <ConfirmDialog
                open={archiveOpen}
                onOpenChange={setArchiveOpen}
                triggerLabel="Arquivar"
                title={`Arquivar contrato ${label}?`}
                description="O contrato sai da lista de ativos, mas nada é apagado. Você pode restaurar depois pela aba Arquivados."
                confirmLabel="Arquivar"
                pendingLabel="Arquivando..."
                pending={pending}
                onConfirm={() =>
                  run(
                    () => archiveContractAction(slug, contractId),
                    () => setArchiveOpen(false),
                  )
                }
              />
            )}
          </>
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
