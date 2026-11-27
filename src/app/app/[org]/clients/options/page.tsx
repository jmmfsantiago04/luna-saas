import Link from "next/link";
import { connection } from "next/server";
import { requireOrg } from "@/lib/auth/org";
import { listClientCategories, listClientSources } from "@/lib/clients/lookups";
import {
  archiveClientCategoryAction,
  archiveClientSourceAction,
  createClientCategoryAction,
  createClientSourceAction,
} from "../actions";
import { LookupCard } from "./lookup-forms";

export const instant = false;

export default async function ClientOptionsPage({ params }: { params: Promise<{ org: string }> }) {
  await connection();
  const { org: slug } = await params;
  const { org } = await requireOrg(slug);
  const [sources, categories] = await Promise.all([
    listClientSources(org.slug),
    listClientCategories(org.slug),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/app/${org.slug}/clients`} className="text-sm text-muted-foreground hover:text-foreground">
          ← Voltar para clientes
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">Origens e categorias</h1>
        <p className="text-sm text-muted-foreground">
          Cada organização monta as próprias listas. Elas aparecem no cadastro de clientes.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <LookupCard
          title="Origens"
          inputId="source-name"
          emptyHint="Ex.: Instagram, WhatsApp, Indicação, Site"
          items={sources}
          createAction={createClientSourceAction.bind(null, org.slug)}
          archiveAction={archiveClientSourceAction.bind(null, org.slug)}
        />
        <LookupCard
          title="Categorias"
          inputId="category-name"
          emptyHint="Ex.: Casamento, Ensaio, Corporativo, Evento"
          items={categories}
          createAction={createClientCategoryAction.bind(null, org.slug)}
          archiveAction={archiveClientCategoryAction.bind(null, org.slug)}
        />
      </div>
    </div>
  );
}
