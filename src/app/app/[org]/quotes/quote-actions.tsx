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
  acceptQuoteAction,
  archiveQuoteAction,
  expireQuoteAction,
  rejectQuoteAction,
  restoreQuoteAction,
  sendQuoteAction,
  type QuoteStatusActionState,
} from "./actions";
import type { QuoteStatusValue } from "./format";

type ActionResult = QuoteStatusActionState | void;

export function QuoteActions({
  slug,
  quoteId,
  status,
  archived,
  label,
  children,
}: {
  slug: string;
  quoteId: string;
  status: QuoteStatusValue;
  archived: boolean;
  /** Ex.: "Nº 3" — usado no texto do diálogo de arquivar. */
  label: string;
  /** Always-visible actions (e.g. Baixar PDF), shown for every status. */
  children?: ReactNode;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);

  function run(action: () => Promise<ActionResult>, onSuccess?: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result && result.error) {
        setError(result.error);
        return;
      }
      onSuccess?.();
    });
  }

  const canArchive = !archived && (status === "draft" || status === "rejected");

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {children}
        {archived ? (
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => run(() => restoreQuoteAction(slug, quoteId))}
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
                  render={<Link href={`/app/${slug}/quotes/${quoteId}/edit`} />}
                >
                  Editar
                </Button>
                <Button
                  size="sm"
                  disabled={pending}
                  onClick={() => run(() => sendQuoteAction(slug, quoteId))}
                >
                  Enviar
                </Button>
              </>
            )}
            {status === "sent" && (
              <>
                <Button
                  size="sm"
                  disabled={pending}
                  onClick={() => run(() => acceptQuoteAction(slug, quoteId))}
                >
                  Aceitar
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() => run(() => rejectQuoteAction(slug, quoteId))}
                >
                  Recusar
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() => run(() => expireQuoteAction(slug, quoteId))}
                >
                  Marcar como expirado
                </Button>
              </>
            )}
            {canArchive && (
              <Dialog open={archiveOpen} onOpenChange={setArchiveOpen}>
                <DialogTrigger render={<Button size="sm" variant="outline" />}>Arquivar</DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Arquivar orçamento {label}?</DialogTitle>
                    <DialogDescription>
                      O orçamento sai da lista de ativos, mas nada é apagado. Você pode restaurar depois pela aba
                      Arquivados.
                    </DialogDescription>
                  </DialogHeader>
                  <DialogFooter>
                    <DialogClose render={<Button variant="outline" />}>Cancelar</DialogClose>
                    <Button
                      variant="destructive"
                      disabled={pending}
                      onClick={() =>
                        run(
                          () => archiveQuoteAction(slug, quoteId),
                          () => setArchiveOpen(false),
                        )
                      }
                    >
                      {pending ? "Arquivando..." : "Arquivar"}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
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
