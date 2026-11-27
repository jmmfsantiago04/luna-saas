import Link from "next/link";
import { connection } from "next/server";
import { requireOrg } from "@/lib/auth/org";
import { createServiceAction } from "../actions";
import { ServiceForm } from "../service-form";

export const instant = false;

export default async function NewServicePage({ params }: { params: Promise<{ org: string }> }) {
  await connection();
  const { org: slug } = await params;
  const { org } = await requireOrg(slug);

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <Link href={`/app/${org.slug}/services`} className="text-sm text-muted-foreground hover:text-foreground">
          ← Voltar para serviços
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">Novo serviço</h1>
      </div>
      <ServiceForm
        action={createServiceAction.bind(null, org.slug)}
        cancelHref={`/app/${org.slug}/services`}
      />
    </div>
  );
}
