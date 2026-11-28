import Link from "next/link";
import { connection } from "next/server";
import { requireOrg } from "@/lib/auth/org";
import { getQuoteFormOptions } from "@/lib/quotes";
import { createQuoteAction } from "../actions";
import { QuoteForm } from "../quote-form";

export const instant = false;

export default async function NewQuotePage({ params }: { params: Promise<{ org: string }> }) {
  await connection();
  const { org: slug } = await params;
  const { org } = await requireOrg(slug);
  const options = await getQuoteFormOptions(org.slug);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link href={`/app/${org.slug}/quotes`} className="text-sm text-muted-foreground hover:text-foreground">
          ← Voltar para orçamentos
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">Novo orçamento</h1>
      </div>
      <QuoteForm
        action={createQuoteAction.bind(null, org.slug)}
        options={options}
        cancelHref={`/app/${org.slug}/quotes`}
        clientsHref={`/app/${org.slug}/clients`}
      />
    </div>
  );
}
