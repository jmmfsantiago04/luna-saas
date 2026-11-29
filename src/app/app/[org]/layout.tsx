import Link from "next/link";
import { connection } from "next/server";
import { signOut } from "@/auth";
import { requireOrg } from "@/lib/auth/org";
import { Button } from "@/components/ui/button";
import { getUserOrgs } from "@/lib/auth/user-orgs";
import { OrgSwitcher } from "@/components/org-switcher";

export const instant = false;

export default async function OrgLayout({ children, params }: { children: React.ReactNode; params: Promise<{ org: string }> }) {
  await connection();
  const { org: slug } = await params;
  const { org, role, user } = await requireOrg(slug);
  const orgs = await getUserOrgs();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between border-b px-6 py-3">
        <div className="flex items-center gap-2"><OrgSwitcher orgs={orgs} currentSlug={org.slug} /> <span className="text-sm font-normal text-muted-foreground">· {role}</span>
          <Link href={`/app/${org.slug}/clients`} className="ml-4 text-sm text-muted-foreground hover:text-foreground">Clientes</Link>
          <Link href={`/app/${org.slug}/services`} className="ml-2 text-sm text-muted-foreground hover:text-foreground">Serviços</Link>
          <Link href={`/app/${org.slug}/quotes`} className="ml-2 text-sm text-muted-foreground hover:text-foreground">Orçamentos</Link>
          <Link href={`/app/${org.slug}/contracts`} className="ml-2 text-sm text-muted-foreground hover:text-foreground">Contratos</Link>
          <Link href={`/app/${org.slug}/financeiro`} className="ml-2 text-sm text-muted-foreground hover:text-foreground">Financeiro</Link>
          <Link href={`/app/${org.slug}/financeiro/analise`} className="ml-2 text-sm text-muted-foreground hover:text-foreground">Análise</Link>
          <Link href={`/app/${org.slug}/members`} className="ml-2 text-sm text-muted-foreground hover:text-foreground">Membros</Link></div>
        <form action={async () => { "use server"; await signOut({ redirectTo: "/login" }); }}>
          <span className="mr-3 text-sm text-muted-foreground">{user.email}</span>
          <Button type="submit" variant="outline" size="sm">Sair</Button>
        </form>
      </header>
      <main className="flex-1 p-6">{children}</main>
    </div>
  );
}
