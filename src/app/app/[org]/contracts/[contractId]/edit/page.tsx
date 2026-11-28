import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { getContract } from "@/lib/contracts";
import { updateContractDraftAction, type ContractDraftFormValues } from "../../actions";
import { CONTRACT_STATUS_LABELS, contractStatusVariant } from "../../format";
import { ContractDraftForm } from "./contract-draft-form";

export const instant = false;

export default async function EditContractPage({
  params,
}: {
  params: Promise<{ org: string; contractId: string }>;
}) {
  await connection();
  const { org: slug, contractId } = await params;
  const { contract, clauses } = await getContract(slug, contractId);
  const detailHref = `/app/${slug}/contracts/${contract.id}`;

  // Só rascunho é editável.
  if (contract.status !== "draft") redirect(detailHref);

  const initial: ContractDraftFormValues = {
    title: contract.title ?? "",
    notes: contract.notes ?? "",
    clauses: clauses.map((clause) => ({ title: clause.title, body: clause.body })),
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link href={detailHref} className="text-sm text-muted-foreground hover:text-foreground">
          ← Voltar para o contrato
        </Link>
        <h1 className="mt-2 flex flex-wrap items-center gap-2 text-2xl font-semibold">
          Editar contrato nº {contract.number}
          <Badge variant={contractStatusVariant(contract.status)}>{CONTRACT_STATUS_LABELS[contract.status]}</Badge>
        </h1>
        <p className="text-sm text-muted-foreground">
          Cliente, valores e datas vêm do orçamento e não podem ser alterados aqui. Você edita o título, as notas e
          as cláusulas.
        </p>
      </div>
      <ContractDraftForm
        action={updateContractDraftAction.bind(null, slug, contract.id)}
        initial={initial}
        cancelHref={detailHref}
      />
    </div>
  );
}
