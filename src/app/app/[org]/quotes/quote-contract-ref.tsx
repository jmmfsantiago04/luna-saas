import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import type { QuoteStatusValue } from "./format";

/** Para orçamento aceito: link "Contrato nº X" se houver contrato aberto, senão "Sem contrato". */
export function QuoteContractRef({
  slug,
  status,
  contract,
}: {
  slug: string;
  status: QuoteStatusValue;
  contract?: { id: string; number: number } | null;
}) {
  if (status !== "accepted") return null;
  if (!contract) {
    return <Badge variant="outline">Sem contrato</Badge>;
  }
  return (
    <Link
      href={`/app/${slug}/contracts/${contract.id}`}
      className="underline-offset-4 hover:underline"
    >
      Contrato nº {contract.number}
    </Link>
  );
}
