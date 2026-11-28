import Link from "next/link";
import { connection } from "next/server";
import { getDefaultTemplate } from "@/lib/contracts";
import { saveTemplateAction, type TemplateFormValues } from "../actions";
import { TemplateForm } from "./template-form";

export const instant = false;

export default async function ContractTemplatePage({ params }: { params: Promise<{ org: string }> }) {
  await connection();
  const { org: slug } = await params;
  const current = await getDefaultTemplate(slug);
  const listHref = `/app/${slug}/contracts`;

  // Sem modelo salvo: formulário vazio (sem texto de exemplo).
  const initial: TemplateFormValues = current
    ? {
        name: current.template.name,
        clauses: current.clauses.map((clause) => ({ title: clause.title, body: clause.body })),
      }
    : { name: "", clauses: [] };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link href={listHref} className="text-sm text-muted-foreground hover:text-foreground">
          ← Voltar para contratos
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">Modelo de contrato</h1>
        <p className="text-sm text-muted-foreground">
          Cláusulas padrão usadas ao criar um contrato a partir de um orçamento aceito. Mudar o modelo não altera
          contratos que já foram criados.
        </p>
        {!current && (
          <p className="mt-2 text-sm text-muted-foreground">
            Você ainda não tem um modelo. Sem modelo, os contratos são criados sem cláusulas.
          </p>
        )}
      </div>
      <TemplateForm action={saveTemplateAction.bind(null, slug)} initial={initial} cancelHref={listHref} />
    </div>
  );
}
