"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { createContractFromQuoteAction } from "../contracts/actions";

export function GenerateContractButton({ slug, quoteId }: { slug: string; quoteId: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="space-y-2">
      <Button
        size="sm"
        disabled={pending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const result = await createContractFromQuoteAction(slug, quoteId);
            if (result && result.ok === false) {
              setError(result.error ?? "Não foi possível gerar o contrato.");
            }
          });
        }}
      >
        {pending ? "Gerando..." : "Gerar contrato"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
