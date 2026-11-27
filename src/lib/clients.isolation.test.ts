/**
 * Integration: CRM clients data layer against Neon DEV.
 * Real list/get/create/update/archive/restore + interactions + requireOrg; auth mocked.
 */
import { after, before, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { config as loadEnv } from "dotenv";

loadEnv({ path: ".env.local" });

function assertDevOnly() {
  assert.equal(process.env.NEON_BRANCH, "dev", "NEON_BRANCH must be dev");
  const url = process.env.DATABASE_URL ?? "";
  const host = url.split("@")[1]?.split("/")[0] ?? "";
  assert.ok(
    host.startsWith("ep-fancy-snow-b6qtmlsp"),
    "DATABASE_URL host must be the neon dev endpoint",
  );
}

assertDevOnly();

type Session = {
  user: { id: string; email: string; name?: string | null };
  sessionVersion: number;
};

const sessionBox: { current: Session | null } = { current: null };

mock.module("server-only", { contents: "" });
mock.module("react", {
  exports: { cache: (fn: unknown) => fn },
});
mock.module("next/navigation", {
  exports: {
    notFound: () => {
      const e = new Error("NOT_FOUND");
      (e as Error & { digest?: string }).digest = "NEXT_HTTP_ERROR_FALLBACK;404";
      throw e;
    },
    redirect: (url: string) => {
      const e = new Error(`REDIRECT:${url}`);
      (e as Error & { digest?: string }).digest = `NEXT_REDIRECT;replace;${url};303`;
      throw e;
    },
  },
});
mock.module("@/auth", {
  exports: {
    auth: async () => sessionBox.current,
    signIn: async () => undefined,
    signOut: async () => undefined,
    handlers: {},
  },
});
mock.module("next/cache", {
  exports: {
    revalidatePath: () => undefined,
  },
});

function isNotFound(err: unknown) {
  return (
    err instanceof Error &&
    ((err as Error & { digest?: string }).digest === "NEXT_HTTP_ERROR_FALLBACK;404" ||
      err.message === "NOT_FOUND")
  );
}

function asSession(user: { id: string; email: string; name?: string | null }): Session {
  return {
    user: { id: user.id, email: user.email, name: user.name ?? null },
    sessionVersion: 0,
  };
}

function interactionFormData(overrides: Record<string, string> = {}) {
  const formData = new FormData();
  formData.set("type", "note");
  formData.set("content", "Nota de teste");
  formData.set("occurredAt", "2026-11-25T15:30");
  for (const [key, value] of Object.entries(overrides)) {
    formData.set(key, value);
  }
  return formData;
}

describe("clients data layer (integration, neon dev)", { concurrency: false }, async () => {
  const runId = `${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`;
  const prefix = `crm-${runId}`;
  const emailA = `${prefix}-owner-a@luna-crm.test`;
  const emailB = `${prefix}-owner-b@luna-crm.test`;
  const slugA = `${prefix}-orga`;
  const slugB = `${prefix}-orgb`;

  const ids = {
    ownerA: "" as string,
    ownerB: "" as string,
    orgA: "" as string,
    orgB: "" as string,
    clientA: "" as string,
    clientB: "" as string,
  };

  const { db } = await import("@/db");
  const schema = await import("@/db/schema");
  const { eq, or, like, inArray } = await import("drizzle-orm");
  const {
    listClients,
    getClient,
    createClient,
    updateClient,
    archiveClient,
    restoreClient,
    listClientTags,
    CLIENTS_PAGE_SIZE,
  } = await import("@/lib/clients");
  const { listClientInteractions, createClientInteraction } = await import(
    "@/lib/clients/interactions"
  );
  const { listClientSources, listClientCategories, createClientSource, createClientCategory, archiveClientSource } =
    await import("@/lib/clients/lookups");
  const { createClientInteractionAction, createClientSourceAction } = await import(
    "@/app/app/[org]/clients/actions"
  );

  const { users, organizations, organizationMembers, clients, clientInteractions, clientSources, clientCategories } =
    schema;

  async function cleanupFixtures() {
    const orgRows = await db
      .select({ id: organizations.id })
      .from(organizations)
      .where(or(eq(organizations.slug, slugA), eq(organizations.slug, slugB)));
    const orgIds = orgRows.map((r) => r.id);
    if (orgIds.length > 0) {
      await db.delete(clientInteractions).where(inArray(clientInteractions.organizationId, orgIds));
      await db.delete(clients).where(inArray(clients.organizationId, orgIds));
      await db.delete(clientSources).where(inArray(clientSources.organizationId, orgIds));
      await db.delete(clientCategories).where(inArray(clientCategories.organizationId, orgIds));
      await db.delete(organizationMembers).where(inArray(organizationMembers.organizationId, orgIds));
      await db.delete(organizations).where(inArray(organizations.id, orgIds));
    }
    const userRows = await db.select({ id: users.id }).from(users).where(like(users.email, `${prefix}-%`));
    const userIds = userRows.map((r) => r.id);
    if (userIds.length > 0) {
      await db.delete(organizationMembers).where(inArray(organizationMembers.userId, userIds));
      await db.delete(users).where(inArray(users.id, userIds));
    }
  }

  async function assertCleanupDone() {
    const leftUsers = await db.select({ id: users.id }).from(users).where(like(users.email, `${prefix}-%`));
    const leftOrgs = await db
      .select({ id: organizations.id })
      .from(organizations)
      .where(or(eq(organizations.slug, slugA), eq(organizations.slug, slugB)));
    assert.equal(leftUsers.length, 0, "fixture users remain");
    assert.equal(leftOrgs.length, 0, "fixture orgs remain");
  }

  before(async () => {
    assertDevOnly();
    await cleanupFixtures();

    const inserted = await db
      .insert(users)
      .values([
        { email: emailA, name: "CRM Owner A", sessionVersion: 0 },
        { email: emailB, name: "CRM Owner B", sessionVersion: 0 },
      ])
      .returning({ id: users.id, email: users.email });
    const byEmail = Object.fromEntries(inserted.map((u) => [u.email, u.id]));
    ids.ownerA = byEmail[emailA]!;
    ids.ownerB = byEmail[emailB]!;

    const [orgA] = await db
      .insert(organizations)
      .values({ name: `CRM Org A ${runId}`, slug: slugA })
      .returning({ id: organizations.id });
    const [orgB] = await db
      .insert(organizations)
      .values({ name: `CRM Org B ${runId}`, slug: slugB })
      .returning({ id: organizations.id });
    ids.orgA = orgA!.id;
    ids.orgB = orgB!.id;

    await db.insert(organizationMembers).values([
      { organizationId: ids.orgA, userId: ids.ownerA, role: "owner" },
      { organizationId: ids.orgB, userId: ids.ownerB, role: "owner" },
    ]);
  });

  after(async () => {
    try {
      await cleanupFixtures();
      await assertCleanupDone();
    } finally {
      sessionBox.current = null;
      try {
        const client =
          (db as unknown as { $client?: { end?: () => Promise<void> } }).$client ??
          (db as unknown as { session?: { client?: { end?: () => Promise<void> } } }).session?.client;
        if (client?.end) await client.end();
      } catch {
        /* ignore */
      }
    }
  });

  it("createClient succeeds and rejects invalid payload", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const bad = await createClient(slugA, { name: "", type: "person" });
    assert.equal(bad.ok, false);
    if (!bad.ok) assert.ok(bad.fieldErrors?.name);

    const created = await createClient(slugA, {
      name: " Alpha Client ",
      type: "company",
      email: "  Alpha@CRM.TEST ",
      phone: "",
      notes: "hello",
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    ids.clientA = created.id;

    const row = await getClient(slugA, ids.clientA);
    assert.equal(row.organizationId, ids.orgA);
    assert.equal(row.name, "Alpha Client");
    assert.equal(row.type, "company");
    assert.equal(row.email, "alpha@crm.test");
    assert.equal(row.phone, null);
    assert.equal(row.notes, "hello");
    assert.equal(row.archivedAt, null);
  });

  it("updateClient updates fields and sets updatedAt; invalid payload returns errors", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const before = await getClient(slugA, ids.clientA);
    const invalid = await updateClient(slugA, ids.clientA, { name: "X", type: "nope" });
    assert.equal(invalid.ok, false);

    const source = await createClientSource(slugA, { name: "web" });
    assert.equal(source.ok, true);
    if (!source.ok) return;

    const ok = await updateClient(slugA, ids.clientA, {
      name: "Alpha Updated",
      type: "person",
      email: "alpha@crm.test",
      phone: "11999990000",
      contact: "João",
      sourceId: source.id,
      notes: "n2",
    });
    assert.equal(ok.ok, true);
    const after = await getClient(slugA, ids.clientA);
    assert.equal(after.name, "Alpha Updated");
    assert.equal(after.type, "person");
    assert.equal(after.phone, "11999990000");
    assert.equal(after.sourceId, source.id);
    assert.equal(after.sourceName, "web");
    assert.ok(after.updatedAt.getTime() >= before.updatedAt.getTime());
    assert.equal(after.organizationId, ids.orgA);
  });

  it("listClients defaults to active, supports search, pagination size, and archived filter", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });

    // Seed enough clients for pagination + search
    for (let i = 0; i < CLIENTS_PAGE_SIZE + 3; i++) {
      const res = await createClient(slugA, {
        name: i === 0 ? "Zebra SearchTarget" : `Bulk Client ${String(i).padStart(2, "0")}`,
        type: "person",
        email: i === 1 ? "searchtarget@crm.test" : null,
      });
      assert.equal(res.ok, true);
    }

    const page1 = await listClients(slugA, {});
    assert.equal(page1.ok, true);
    if (!page1.ok) return;
    assert.equal(page1.pageSize, CLIENTS_PAGE_SIZE);
    assert.equal(page1.items.length, CLIENTS_PAGE_SIZE);
    assert.ok(page1.total >= CLIENTS_PAGE_SIZE + 4); // + original Alpha
    assert.ok(page1.pageCount >= 2);
    assert.equal(page1.items.every((c) => c.organizationId === ids.orgA), true);
    assert.equal(page1.items.every((c) => c.archivedAt === null), true);

    const page2 = await listClients(slugA, { page: 2 });
    assert.equal(page2.ok, true);
    if (page2.ok) assert.ok(page2.items.length >= 1);

    const byName = await listClients(slugA, { q: "SearchTarget" });
    assert.equal(byName.ok, true);
    if (byName.ok) {
      assert.ok(byName.items.some((c) => c.name.includes("SearchTarget")));
      assert.equal(byName.items.every((c) => c.organizationId === ids.orgA), true);
    }

    const byEmail = await listClients(slugA, { q: "searchtarget@crm.test" });
    assert.equal(byEmail.ok, true);
    if (byEmail.ok) assert.ok(byEmail.items.some((c) => c.email === "searchtarget@crm.test"));

    await archiveClient(slugA, ids.clientA);
    const active = await listClients(slugA, { status: "active" });
    assert.equal(active.ok, true);
    if (active.ok) assert.equal(active.items.some((c) => c.id === ids.clientA), false);

    const archived = await listClients(slugA, { status: "archived" });
    assert.equal(archived.ok, true);
    if (archived.ok) {
      assert.ok(archived.items.some((c) => c.id === ids.clientA));
      assert.equal(archived.items.every((c) => c.archivedAt !== null), true);
    }

    await restoreClient(slugA, ids.clientA);
    const restored = await getClient(slugA, ids.clientA);
    assert.equal(restored.archivedAt, null);
  });

  it("cross-org list/get/update/archive/restore are denied (notFound)", async () => {
    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    const createdB = await createClient(slugB, { name: "Org B Client", type: "person" });
    assert.equal(createdB.ok, true);
    if (!createdB.ok) return;
    ids.clientB = createdB.id;

    // B cannot use slug A
    await assert.rejects(async () => listClients(slugA, {}), isNotFound);
    await assert.rejects(async () => getClient(slugA, ids.clientA), isNotFound);
    await assert.rejects(async () => updateClient(slugA, ids.clientA, { name: "hack", type: "person" }), isNotFound);
    await assert.rejects(async () => archiveClient(slugA, ids.clientA), isNotFound);
    await assert.rejects(async () => restoreClient(slugA, ids.clientA), isNotFound);

    // B on own slug cannot read/update A's client id (foreign tenant row)
    await assert.rejects(async () => getClient(slugB, ids.clientA), isNotFound);
    await assert.rejects(async () => updateClient(slugB, ids.clientA, { name: "hack", type: "person" }), isNotFound);
    await assert.rejects(async () => archiveClient(slugB, ids.clientA), isNotFound);
    await assert.rejects(async () => restoreClient(slugB, ids.clientA), isNotFound);

    // A list must not include B's client
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const listA = await listClients(slugA, { status: "active" });
    assert.equal(listA.ok, true);
    if (listA.ok) assert.equal(listA.items.some((c) => c.id === ids.clientB), false);

    // invalid uuid → notFound
    await assert.rejects(async () => getClient(slugA, "not-a-uuid"), isNotFound);
  });

  it("search covers phone/instagram/document and tag filter + listClientTags stay in-org", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const a1 = await createClient(slugA, {
      name: "Tagged A1", type: "person", phone: "71988887777", instagram: "@luna_tag_a1",
      document: "123.456.789-00", tags: "vip, noiva",
    });
    const a2 = await createClient(slugA, { name: "Tagged A2", type: "person", tags: ["noiva"] });
    assert.equal(a1.ok && a2.ok, true);
    if (!a1.ok || !a2.ok) return;

    for (const q of ["988887777", "luna_tag_a1", "456.789"]) {
      const res = await listClients(slugA, { q });
      assert.equal(res.ok, true);
      if (res.ok) assert.deepEqual(res.items.map((c) => c.id), [a1.id], q);
    }
    const literal = await listClients(slugA, { q: "%" });
    assert.equal(literal.ok, true);
    if (literal.ok) assert.equal(literal.items.length, 0);

    const vip = await listClients(slugA, { tag: "vip" });
    assert.equal(vip.ok, true);
    if (vip.ok) assert.deepEqual(vip.items.map((c) => c.id), [a1.id]);
    const noiva = await listClients(slugA, { tag: "noiva" });
    if (noiva.ok) assert.deepEqual(new Set(noiva.items.map((c) => c.id)), new Set([a1.id, a2.id]));
    const combo = await listClients(slugA, { tag: "noiva", q: "A2" });
    if (combo.ok) assert.deepEqual(combo.items.map((c) => c.id), [a2.id]);

    assert.deepEqual(await listClientTags(slugA), ["noiva", "vip"]);

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    const b = await createClient(slugB, { name: "Tagged B", type: "person", tags: "segredo-b, vip" });
    assert.equal(b.ok, true);
    assert.deepEqual(await listClientTags(slugB), ["segredo-b", "vip"]);
    const bVip = await listClients(slugB, { tag: "vip" });
    if (bVip.ok) assert.equal(bVip.items.every((c) => c.organizationId === ids.orgB), true);
    await assert.rejects(async () => listClientTags(slugA), isNotFound);

    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    assert.equal((await listClientTags(slugA)).includes("segredo-b"), false);
    const aSeg = await listClients(slugA, { tag: "segredo-b" });
    if (aSeg.ok) assert.equal(aSeg.items.length, 0);
  });

  it("client interactions stay in-org, stamp session org/user, and refuse archived clients", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA, name: "CRM Owner A" });

    const fields = {
      type: "note" as const,
      content: "Ligação de follow-up",
      occurredAt: new Date("2026-11-25T18:30:00.000Z"),
    };

    const created = await createClientInteraction(ids.orgA, ids.ownerA, ids.clientA, fields);
    assert.equal(created.ok, true);
    if (!created.ok) return;

    const [row] = await db
      .select()
      .from(clientInteractions)
      .where(eq(clientInteractions.id, created.id))
      .limit(1);
    assert.ok(row);
    assert.equal(row.organizationId, ids.orgA);
    assert.equal(row.createdBy, ids.ownerA);
    assert.equal(row.clientId, ids.clientA);
    assert.equal(row.content, fields.content);
    assert.equal(row.type, "note");

    const listed = await listClientInteractions(ids.orgA, ids.clientA);
    const item = listed.find((entry) => entry.id === created.id);
    assert.ok(item);
    assert.equal(item.authorName, "CRM Owner A");
    assert.equal(item.occurredAt.toISOString(), "2026-11-25T18:30:00.000Z");

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB, name: "CRM Owner B" });
    await assert.rejects(async () => listClientInteractions(ids.orgB, ids.clientA), isNotFound);
    await assert.rejects(
      async () => createClientInteraction(ids.orgB, ids.ownerB, ids.clientA, fields),
      isNotFound,
    );
    await assert.rejects(async () => listClientInteractions(ids.orgA, ids.clientB), isNotFound);
    await assert.rejects(async () => listClientInteractions(ids.orgA, "not-a-uuid"), isNotFound);

    sessionBox.current = asSession({ id: ids.ownerA, email: emailA, name: "CRM Owner A" });
    await archiveClient(slugA, ids.clientA);
    const refused = await createClientInteraction(ids.orgA, ids.ownerA, ids.clientA, {
      ...fields,
      content: "Depois de arquivar",
    });
    assert.equal(refused.ok, false);
    if (!refused.ok) {
      assert.equal(refused.error, "Não é possível registrar interação em cliente arquivado");
    }

    const afterArchive = await listClientInteractions(ids.orgA, ids.clientA);
    assert.ok(afterArchive.some((entry) => entry.id === created.id));
  });

  it("lists interactions by occurredAt desc, then createdAt desc", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA, name: "CRM Owner A" });
    const created = await createClient(slugA, { name: "Cliente da linha do tempo", type: "person" });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    const add = (type: "note" | "call" | "meeting" | "whatsapp", content: string, iso: string) =>
      createClientInteraction(ids.orgA, ids.ownerA, created.id, {
        type,
        content,
        occurredAt: new Date(iso),
      });

    const results = [
      await add("note", "mais antiga", "2026-01-01T12:00:00.000Z"),
      await add("call", "empate-primeiro", "2026-03-01T12:00:00.000Z"),
      await add("meeting", "empate-depois", "2026-03-01T12:00:00.000Z"),
      await add("whatsapp", "mais recente", "2026-06-01T12:00:00.000Z"),
    ];
    assert.equal(results.every((r) => r.ok), true);

    const listed = await listClientInteractions(ids.orgA, created.id);
    assert.deepEqual(
      listed.map((item) => item.content),
      ["mais recente", "empate-depois", "empate-primeiro", "mais antiga"],
    );
  });

  it("shows a null authorName after the author user is deleted", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA, name: "CRM Owner A" });
    const created = await createClient(slugA, { name: "Cliente do autor removido", type: "person" });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    const ghostEmail = `${prefix}-ghost@luna-crm.test`;
    const [ghost] = await db
      .insert(users)
      .values({ email: ghostEmail, name: "Autor Temporário", sessionVersion: 0 })
      .returning({ id: users.id });
    assert.ok(ghost);
    await db.insert(organizationMembers).values({
      organizationId: ids.orgA,
      userId: ghost.id,
      role: "admin",
    });

    const createdIx = await createClientInteraction(ids.orgA, ghost.id, created.id, {
      type: "note",
      content: "escrito por quem vai sair",
      occurredAt: new Date("2026-04-01T12:00:00.000Z"),
    });
    assert.equal(createdIx.ok, true);

    await db.delete(users).where(eq(users.id, ghost.id));

    const listed = await listClientInteractions(ids.orgA, created.id);
    const item = listed.find((entry) => entry.content === "escrito por quem vai sair");
    assert.ok(item);
    assert.equal(item.createdBy, null);
    assert.equal(item.authorName, null);
  });

  it("createClientInteractionAction validates FormData, ignores extra org id, and enforces requireOrg", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA, name: "CRM Owner A" });
    const created = await createClient(slugA, { name: "Cliente da action", type: "person" });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    const countRows = async () => {
      const rows = await db
        .select({ id: clientInteractions.id })
        .from(clientInteractions)
        .where(eq(clientInteractions.clientId, created.id));
      return rows.length;
    };

    assert.equal(await countRows(), 0);

    const invalid = await createClientInteractionAction(
      slugA,
      created.id,
      {},
      interactionFormData({ content: "   " }),
    );
    assert.equal(invalid.ok, undefined);
    assert.equal(invalid.error, "Dados inválidos");
    assert.ok(invalid.fieldErrors?.content);
    assert.equal(await countRows(), 0);

    const saved = await createClientInteractionAction(
      slugA,
      created.id,
      {},
      interactionFormData({ organizationId: ids.orgB }),
    );
    assert.equal(saved.ok, true);
    assert.equal(await countRows(), 1);

    const [row] = await db
      .select()
      .from(clientInteractions)
      .where(eq(clientInteractions.clientId, created.id))
      .limit(1);
    assert.ok(row);
    assert.equal(row.organizationId, ids.orgA);
    assert.equal(row.createdBy, ids.ownerA);
    assert.equal(row.content, "Nota de teste");

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB, name: "CRM Owner B" });
    await assert.rejects(
      async () => createClientInteractionAction(slugA, created.id, {}, interactionFormData()),
      isNotFound,
    );
    assert.equal(await countRows(), 1);
  });

  it("createClient can use a source and category from the same org", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const source = await createClientSource(slugA, { name: "Instagram" });
    const category = await createClientCategory(slugA, { name: "Casamento" });
    assert.equal(source.ok, true);
    assert.equal(category.ok, true);
    if (!source.ok || !category.ok) return;

    const created = await createClient(slugA, {
      name: "Cliente com origem",
      type: "person",
      sourceId: source.id,
      categoryId: category.id,
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    const row = await getClient(slugA, created.id);
    assert.equal(row.organizationId, ids.orgA);
    assert.equal(row.sourceId, source.id);
    assert.equal(row.sourceName, "Instagram");
    assert.equal(row.categoryId, category.id);
    assert.equal(row.categoryName, "Casamento");
  });

  it("rejects another org's sourceId or categoryId and does not save", async () => {
    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    const sourceB = await createClientSource(slugB, { name: "Origem B apenas" });
    const categoryB = await createClientCategory(slugB, { name: "Categoria B apenas" });
    assert.equal(sourceB.ok, true);
    assert.equal(categoryB.ok, true);
    if (!sourceB.ok || !categoryB.ok) return;

    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const before = await db
      .select({ id: clients.id })
      .from(clients)
      .where(eq(clients.organizationId, ids.orgA));

    const created = await createClient(slugA, {
      name: "Não deve nascer",
      type: "person",
      sourceId: sourceB.id,
      categoryId: categoryB.id,
    });
    assert.equal(created.ok, false);
    if (created.ok) return;
    assert.deepEqual(created.fieldErrors?.sourceId, ["Origem inválida"]);
    assert.deepEqual(created.fieldErrors?.categoryId, ["Categoria inválida"]);

    const after = await db
      .select({ id: clients.id })
      .from(clients)
      .where(eq(clients.organizationId, ids.orgA));
    assert.equal(after.length, before.length);

    const updated = await updateClient(slugA, ids.clientA, {
      name: "Alpha Updated",
      type: "person",
      sourceId: sourceB.id,
    });
    assert.equal(updated.ok, false);
    if (!updated.ok) assert.deepEqual(updated.fieldErrors?.sourceId, ["Origem inválida"]);
    const row = await getClient(slugA, ids.clientA);
    assert.notEqual(row.sourceId, sourceB.id);
  });

  it("lists sources and categories only for the session org and notFound across orgs", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const sourceA = await createClientSource(slugA, { name: "Origem lista A" });
    const categoryA = await createClientCategory(slugA, { name: "Categoria lista A" });
    assert.equal(sourceA.ok, true);
    assert.equal(categoryA.ok, true);

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    const sourceB = await createClientSource(slugB, { name: "Origem lista B" });
    const categoryB = await createClientCategory(slugB, { name: "Categoria lista B" });
    assert.equal(sourceB.ok, true);
    assert.equal(categoryB.ok, true);
    if (!sourceA.ok || !sourceB.ok) return;

    const listedB = await listClientSources(slugB);
    assert.equal(listedB.some((item) => item.name === "Origem lista B"), true);
    assert.equal(listedB.some((item) => item.name === "Origem lista A"), false);
    const catsB = await listClientCategories(slugB);
    assert.equal(catsB.some((item) => item.name === "Categoria lista B"), true);
    assert.equal(catsB.some((item) => item.name === "Categoria lista A"), false);

    await assert.rejects(async () => listClientSources(slugA), isNotFound);
    await assert.rejects(async () => listClientCategories(slugA), isNotFound);
    await assert.rejects(async () => createClientSource(slugA, { name: "hack" }), isNotFound);
    await assert.rejects(async () => archiveClientSource(slugA, sourceA.id), isNotFound);

    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const listedA = await listClientSources(slugA);
    assert.equal(listedA.some((item) => item.name === "Origem lista A"), true);
    assert.equal(listedA.some((item) => item.name === "Origem lista B"), false);
  });

  it("archived source stays on existing client but is hidden and unusable for new ones", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const source = await createClientSource(slugA, { name: "Para arquivar" });
    const category = await createClientCategory(slugA, { name: "Categoria estável" });
    assert.equal(source.ok, true);
    assert.equal(category.ok, true);
    if (!source.ok || !category.ok) return;

    const created = await createClient(slugA, {
      name: "Cliente da origem arquivada",
      type: "person",
      sourceId: source.id,
      categoryId: category.id,
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    await archiveClientSource(slugA, source.id);

    const active = await listClientSources(slugA);
    assert.equal(active.some((item) => item.id === source.id), false);

    const withArchived = await listClientSources(slugA, { includeArchived: true });
    const archivedRow = withArchived.find((item) => item.id === source.id);
    assert.ok(archivedRow);
    assert.ok(archivedRow.archivedAt);

    const existing = await getClient(slugA, created.id);
    assert.equal(existing.sourceId, source.id);
    assert.equal(existing.sourceName, "Para arquivar");

    const kept = await updateClient(slugA, created.id, {
      name: "Cliente da origem arquivada",
      type: "person",
      sourceId: source.id,
      categoryId: category.id,
    });
    assert.equal(kept.ok, true);

    const fresh = await createClient(slugA, {
      name: "Cliente novo não pode usar origem arquivada",
      type: "person",
      sourceId: source.id,
    });
    assert.equal(fresh.ok, false);
    if (!fresh.ok) assert.deepEqual(fresh.fieldErrors?.sourceId, ["Origem inválida"]);
  });

  it("rejects a duplicate lookup name in the same org, case-insensitively, but allows it in another org", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const first = await createClientSource(slugA, { name: "Instagram Ads" });
    assert.equal(first.ok, true);
    const dup = await createClientSource(slugA, { name: "  instagram ads  " });
    assert.equal(dup.ok, false);
    if (!dup.ok) assert.deepEqual(dup.fieldErrors?.name, ["Já existe uma origem com esse nome"]);

    const cat = await createClientCategory(slugA, { name: "Ensaio Plus" });
    assert.equal(cat.ok, true);
    const catDup = await createClientCategory(slugA, { name: "ensaio plus" });
    assert.equal(catDup.ok, false);
    if (!catDup.ok) assert.deepEqual(catDup.fieldErrors?.name, ["Já existe uma categoria com esse nome"]);

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    const other = await createClientSource(slugB, { name: "Instagram Ads" });
    assert.equal(other.ok, true);
  });

  it("sourceId and categoryId filters stay in-org", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const sourceA = await createClientSource(slugA, { name: "Filtro origem A" });
    const categoryA = await createClientCategory(slugA, { name: "Filtro categoria A" });
    assert.equal(sourceA.ok, true);
    assert.equal(categoryA.ok, true);
    if (!sourceA.ok || !categoryA.ok) return;

    const a1 = await createClient(slugA, {
      name: "Filtro A1",
      type: "person",
      sourceId: sourceA.id,
      categoryId: categoryA.id,
    });
    const a2 = await createClient(slugA, { name: "Filtro A2", type: "person" });
    assert.equal(a1.ok, true);
    assert.equal(a2.ok, true);

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    const sourceB = await createClientSource(slugB, { name: "Filtro origem B" });
    assert.equal(sourceB.ok, true);
    if (!sourceB.ok) return;
    const b1 = await createClient(slugB, { name: "Filtro B1", type: "person", sourceId: sourceB.id });
    assert.equal(b1.ok, true);

    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const bySource = await listClients(slugA, { sourceId: sourceA.id });
    assert.equal(bySource.ok, true);
    if (!bySource.ok) return;
    assert.ok(bySource.items.every((row) => row.sourceId === sourceA.id && row.organizationId === ids.orgA));
    assert.ok(bySource.items.some((row) => row.name === "Filtro A1"));
    assert.equal(bySource.items.some((row) => row.name === "Filtro A2" || row.name === "Filtro B1"), false);

    const byCategory = await listClients(slugA, { categoryId: categoryA.id });
    assert.equal(byCategory.ok, true);
    if (!byCategory.ok) return;
    assert.ok(byCategory.items.every((row) => row.categoryId === categoryA.id && row.organizationId === ids.orgA));

    const crossed = await listClients(slugA, { sourceId: sourceB.id });
    assert.equal(crossed.ok, true);
    if (!crossed.ok) return;
    assert.equal(crossed.items.length, 0);
    assert.equal(crossed.items.some((row) => row.name === "Filtro B1"), false);

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    await assert.rejects(async () => listClients(slugA, { sourceId: sourceA.id }), isNotFound);
  });

  it("createClientSourceAction ignores organizationId in FormData and stamps the session org", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });

    function sourceFormData(overrides: Record<string, string> = {}) {
      const formData = new FormData();
      formData.set("name", "Origem da action");
      for (const [key, value] of Object.entries(overrides)) formData.set(key, value);
      return formData;
    }

    const countNamed = async () => {
      const rows = await db
        .select({ id: clientSources.id })
        .from(clientSources)
        .where(eq(clientSources.name, "Origem da action"));
      return rows.length;
    };

    assert.equal(await countNamed(), 0);

    const invalid = await createClientSourceAction(slugA, {}, sourceFormData({ name: "   " }));
    assert.equal(invalid.ok, undefined);
    assert.equal(invalid.error, "Dados inválidos");
    assert.ok(invalid.fieldErrors?.name);
    assert.equal(await countNamed(), 0);

    const saved = await createClientSourceAction(slugA, {}, sourceFormData({ organizationId: ids.orgB }));
    assert.equal(saved.ok, true);
    assert.equal(await countNamed(), 1);

    const [row] = await db
      .select()
      .from(clientSources)
      .where(eq(clientSources.name, "Origem da action"))
      .limit(1);
    assert.ok(row);
    assert.equal(row.organizationId, ids.orgA);
    assert.notEqual(row.organizationId, ids.orgB);

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    await assert.rejects(
      async () => createClientSourceAction(slugA, {}, sourceFormData({ name: "Outra origem da action" })),
      isNotFound,
    );
    assert.equal(await countNamed(), 1);
  });
});
