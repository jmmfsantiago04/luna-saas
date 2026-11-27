import "server-only";

import { and, desc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { clientInteractions, clients, users } from "@/db/schema";
import type { InteractionFields } from "@/lib/clients/interaction-validation";

const clientIdSchema = z.uuid("ID de cliente inválido");

export type InteractionListItem = {
  id: string;
  type: InteractionFields["type"];
  content: string;
  occurredAt: Date;
  createdAt: Date;
  createdBy: string | null;
  authorName: string | null;
};

export type InteractionMutationResult =
  | { ok: true; id: string }
  | { ok: false; error: string };

function parseClientId(clientId: string) {
  const parsed = clientIdSchema.safeParse(clientId);
  if (!parsed.success) notFound();
  return parsed.data;
}

async function getOrgClient(orgId: string, clientId: string) {
  const id = parseClientId(clientId);
  const [row] = await db
    .select({
      id: clients.id,
      archivedAt: clients.archivedAt,
    })
    .from(clients)
    .where(and(eq(clients.id, id), eq(clients.organizationId, orgId)))
    .limit(1);

  if (!row) notFound();
  return row;
}

export async function listClientInteractions(
  orgId: string,
  clientId: string,
): Promise<InteractionListItem[]> {
  const client = await getOrgClient(orgId, clientId);

  return db
    .select({
      id: clientInteractions.id,
      type: clientInteractions.type,
      content: clientInteractions.content,
      occurredAt: clientInteractions.occurredAt,
      createdAt: clientInteractions.createdAt,
      createdBy: clientInteractions.createdBy,
      authorName: users.name,
    })
    .from(clientInteractions)
    .leftJoin(users, eq(clientInteractions.createdBy, users.id))
    .where(
      and(
        eq(clientInteractions.organizationId, orgId),
        eq(clientInteractions.clientId, client.id),
      ),
    )
    .orderBy(desc(clientInteractions.occurredAt), desc(clientInteractions.createdAt));
}

export async function createClientInteraction(
  orgId: string,
  userId: string,
  clientId: string,
  fields: InteractionFields,
): Promise<InteractionMutationResult> {
  const client = await getOrgClient(orgId, clientId);

  if (client.archivedAt) {
    return { ok: false, error: "Não é possível registrar interação em cliente arquivado" };
  }

  const [row] = await db
    .insert(clientInteractions)
    .values({
      ...fields,
      organizationId: orgId,
      clientId: client.id,
      createdBy: userId,
    })
    .returning({ id: clientInteractions.id });

  if (!row) return { ok: false, error: "Não foi possível registrar a interação" };
  return { ok: true, id: row.id };
}
