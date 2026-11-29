/**
 * Integration: quotes data layer against Neon DEV.
 * Real create/list/get/update/archive/restore/status + requireOrg; auth mocked.
 * Temporary orgs only — does not touch luna-teste.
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

function isRedirect(err: unknown, to?: string) {
  return (
    err instanceof Error &&
    err.message.startsWith("REDIRECT:") &&
    (to === undefined || err.message === `REDIRECT:${to}`)
  );
}

function asSession(user: { id: string; email: string; name?: string | null }): Session {
  return {
    user: { id: user.id, email: user.email, name: user.name ?? null },
    sessionVersion: 0,
  };
}

function quoteFields(clientId: string, overrides: Record<string, unknown> = {}) {
  const itemsOverride = (overrides.items as unknown[] | undefined) ?? undefined;
  const rest = { ...overrides };
  delete rest.items;
  return {
    clientId,
    title: "Casamento Ana",
    items: itemsOverride ?? [
      {
        name: "MADELEINE",
        durationHours: "6",
        quantity: "1",
        unitPrice: "1.500,00",
        extraHours: "0",
      },
    ],
    ...rest,
  };
}

function quoteFormData(
  clientId: string,
  options: { serviceId?: string; title?: string; organizationId?: string; name?: string } = {},
) {
  const formData = new FormData();
  formData.set("clientId", clientId);
  formData.set("title", options.title ?? "Orçamento via action");
  formData.set("itemName_0", options.name ?? "MADELEINE");
  formData.set("itemQuantity_0", "1");
  formData.set("itemUnitPrice_0", "1.500,00");
  formData.set("itemDurationHours_0", "6");
  formData.set("itemExtraHours_0", "0");
  if (options.serviceId) formData.set("itemServiceId_0", options.serviceId);
  if (options.organizationId) formData.set("organizationId", options.organizationId);
  return formData;
}

describe("quotes data layer (integration, neon dev)", { concurrency: false }, async () => {
  const runId = `${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`;
  const prefix = `qte-${runId}`;
  const emailA = `${prefix}-owner-a@luna-qte.test`;
  const emailB = `${prefix}-owner-b@luna-qte.test`;
  const slugA = `${prefix}-orga`;
  const slugB = `${prefix}-orgb`;

  const ids = {
    ownerA: "" as string,
    ownerB: "" as string,
    orgA: "" as string,
    orgB: "" as string,
    clientA1: "" as string,
    clientA2: "" as string,
    clientB: "" as string,
    serviceA: "" as string,
    serviceB: "" as string,
    quoteA: "" as string,
    quoteB: "" as string,
    quoteAction: "" as string,
    quoteSent: "" as string,
    quoteRejected: "" as string,
    quoteA2: "" as string,
  };

  const { db } = await import("@/db");
  const schema = await import("@/db/schema");
  const { eq, or, like, inArray } = await import("drizzle-orm");
  const {
    listQuotes,
    listQuotesForClient,
    getQuote,
    createQuote,
    updateQuote,
    archiveQuote,
    restoreQuote,
    sendQuote,
    acceptQuote,
    rejectQuote,
    expireQuote,
  } = await import("@/lib/quotes");
  const { getContractForQuote } = await import("@/lib/contracts");
  const { createQuoteAction } = await import("@/app/app/[org]/quotes/actions");

  const {
    users,
    organizations,
    organizationMembers,
    clients,
    services,
    quotes,
    quoteItems,
    organizationCommercialSettings,
    contracts,
    contractClauses,
    contractTemplates,
    contractTemplateClauses,
    receivables,
  } = schema;

  async function cleanupFixtures() {
    const orgRows = await db
      .select({ id: organizations.id, slug: organizations.slug })
      .from(organizations)
      .where(or(eq(organizations.slug, slugA), eq(organizations.slug, slugB)));
    const orgIds = orgRows.map((r) => r.id);
    assert.equal(
      orgRows.some((r) => r.slug === "luna-teste"),
      false,
      "cleanup must not select luna-teste",
    );
    if (orgIds.length > 0) {
      await db.delete(receivables).where(inArray(receivables.organizationId, orgIds));
      await db.delete(contractClauses).where(inArray(contractClauses.organizationId, orgIds));
      await db.delete(contracts).where(inArray(contracts.organizationId, orgIds));
      await db.delete(contractTemplateClauses).where(inArray(contractTemplateClauses.organizationId, orgIds));
      await db.delete(contractTemplates).where(inArray(contractTemplates.organizationId, orgIds));
      await db.delete(quoteItems).where(inArray(quoteItems.organizationId, orgIds));
      await db.delete(quotes).where(inArray(quotes.organizationId, orgIds));
      await db
        .delete(organizationCommercialSettings)
        .where(inArray(organizationCommercialSettings.organizationId, orgIds));
      await db.delete(services).where(inArray(services.organizationId, orgIds));
      await db.delete(clients).where(inArray(clients.organizationId, orgIds));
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
        { email: emailA, name: "Qte Owner A", sessionVersion: 0 },
        { email: emailB, name: "Qte Owner B", sessionVersion: 0 },
      ])
      .returning({ id: users.id, email: users.email });
    const byEmail = Object.fromEntries(inserted.map((u) => [u.email, u.id]));
    ids.ownerA = byEmail[emailA]!;
    ids.ownerB = byEmail[emailB]!;

    const [orgA] = await db
      .insert(organizations)
      .values({ name: `Qte Org A ${runId}`, slug: slugA })
      .returning({ id: organizations.id });
    const [orgB] = await db
      .insert(organizations)
      .values({ name: `Qte Org B ${runId}`, slug: slugB })
      .returning({ id: organizations.id });
    ids.orgA = orgA!.id;
    ids.orgB = orgB!.id;

    await db.insert(organizationMembers).values([
      { organizationId: ids.orgA, userId: ids.ownerA, role: "owner" },
      { organizationId: ids.orgB, userId: ids.ownerB, role: "owner" },
    ]);

    const [clientA1] = await db
      .insert(clients)
      .values({ organizationId: ids.orgA, name: "Cliente A1", type: "person" })
      .returning({ id: clients.id });
    const [clientA2] = await db
      .insert(clients)
      .values({ organizationId: ids.orgA, name: "Cliente A2", type: "person" })
      .returning({ id: clients.id });
    const [clientB] = await db
      .insert(clients)
      .values({ organizationId: ids.orgB, name: "Cliente B", type: "person" })
      .returning({ id: clients.id });
    ids.clientA1 = clientA1!.id;
    ids.clientA2 = clientA2!.id;
    ids.clientB = clientB!.id;

    const [serviceA] = await db
      .insert(services)
      .values({
        organizationId: ids.orgA,
        name: "MADELEINE",
        durationMinutes: 360,
        priceCents: 150_000,
        extraHourPriceCents: 30_000,
        plusTravel: true,
        deliverables: ["Stories no dia seguinte"],
      })
      .returning({ id: services.id });
    const [serviceB] = await db
      .insert(services)
      .values({
        organizationId: ids.orgB,
        name: "Pacote Beta",
        durationMinutes: 480,
        priceCents: 195_000,
      })
      .returning({ id: services.id });
    ids.serviceA = serviceA!.id;
    ids.serviceB = serviceB!.id;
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

  it("createQuote and listQuotes stay in the session org (numbers are per-org)", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });

    const bad = await createQuote(slugA, quoteFields(ids.clientA1, { title: "x", items: [] }));
    assert.equal(bad.ok, false);

    const created = await createQuote(
      slugA,
      quoteFields(ids.clientA1, {
        items: [
          {
            serviceId: ids.serviceA,
            name: "MADELEINE",
            durationHours: "6",
            quantity: "1",
            unitPrice: "1.500,00",
            extraHours: "0",
          },
        ],
      }),
    );
    assert.equal(created.ok, true);
    if (!created.ok) return;
    ids.quoteA = created.id;

    const row = await getQuote(slugA, ids.quoteA);
    assert.equal(row.quote.organizationId, ids.orgA);
    assert.equal(row.quote.clientId, ids.clientA1);
    assert.equal(row.quote.number, 1);
    assert.equal(row.quote.status, "draft");
    assert.equal(row.quote.title, "Casamento Ana");
    assert.equal(row.items.length, 1);
    assert.equal(row.items[0]!.serviceId, ids.serviceA);
    assert.equal(row.items[0]!.unitPriceCents, 150_000);
    assert.equal(row.quote.archivedAt, null);

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    const createdB = await createQuote(slugB, quoteFields(ids.clientB, { title: "Orçamento B" }));
    assert.equal(createdB.ok, true);
    if (!createdB.ok) return;
    ids.quoteB = createdB.id;
    const rowB = await getQuote(slugB, ids.quoteB);
    assert.equal(rowB.quote.organizationId, ids.orgB);
    assert.equal(rowB.quote.number, 1, "each org has its own number sequence");

    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const listed = await listQuotes(slugA, { status: "active" });
    assert.ok(listed.some((q) => q.id === ids.quoteA));
    assert.equal(listed.some((q) => q.id === ids.quoteB), false);
    assert.equal(listed.every((q) => q.organizationId === ids.orgA), true);
    assert.equal(listed.every((q) => q.archivedAt === null), true);
  });

  it("cross-org get/update/archive/restore/status are denied (notFound)", async () => {
    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });

    await assert.rejects(async () => listQuotes(slugA), isNotFound);
    await assert.rejects(async () => getQuote(slugA, ids.quoteA), isNotFound);
    await assert.rejects(async () => updateQuote(slugA, ids.quoteA, quoteFields(ids.clientA1)), isNotFound);
    await assert.rejects(async () => archiveQuote(slugA, ids.quoteA), isNotFound);
    await assert.rejects(async () => restoreQuote(slugA, ids.quoteA), isNotFound);
    await assert.rejects(async () => sendQuote(slugA, ids.quoteA), isNotFound);
    await assert.rejects(async () => acceptQuote(slugA, ids.quoteA), isNotFound);
    await assert.rejects(async () => rejectQuote(slugA, ids.quoteA), isNotFound);
    await assert.rejects(async () => expireQuote(slugA, ids.quoteA), isNotFound);

    await assert.rejects(async () => getQuote(slugB, ids.quoteA), isNotFound);
    await assert.rejects(async () => updateQuote(slugB, ids.quoteA, quoteFields(ids.clientB)), isNotFound);
    await assert.rejects(async () => archiveQuote(slugB, ids.quoteA), isNotFound);
    await assert.rejects(async () => restoreQuote(slugB, ids.quoteA), isNotFound);
    await assert.rejects(async () => sendQuote(slugB, ids.quoteA), isNotFound);
    await assert.rejects(async () => acceptQuote(slugB, ids.quoteA), isNotFound);
    await assert.rejects(async () => rejectQuote(slugB, ids.quoteA), isNotFound);
    await assert.rejects(async () => expireQuote(slugB, ids.quoteA), isNotFound);

    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const listA = await listQuotes(slugA, { status: "active" });
    assert.equal(listA.some((q) => q.id === ids.quoteB), false);
    await assert.rejects(async () => getQuote(slugA, "not-a-uuid"), isNotFound);
    const stillDraft = await getQuote(slugA, ids.quoteA);
    assert.equal(stillDraft.quote.status, "draft");
    assert.equal(stillDraft.quote.title, "Casamento Ana");
  });

  it("rejects a client or service from another org", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });

    const otherClient = await createQuote(slugA, quoteFields(ids.clientB));
    assert.equal(otherClient.ok, false);
    if (!otherClient.ok) {
      assert.equal(otherClient.error, "Cliente inválido");
      assert.ok(otherClient.fieldErrors?.clientId);
    }

    const otherService = await createQuote(
      slugA,
      quoteFields(ids.clientA1, {
        items: [
          {
            serviceId: ids.serviceB,
            name: "Pacote Beta",
            quantity: "1",
            unitPrice: "1.950,00",
            extraHours: "0",
          },
        ],
      }),
    );
    assert.equal(otherService.ok, false);
    if (!otherService.ok) {
      assert.equal(otherService.error, "Serviço inválido");
    }

    const listed = await listQuotes(slugA, { status: "active" });
    assert.equal(listed.some((q) => q.clientId === ids.clientB), false);
  });

  it("createQuoteAction ignores organizationId in FormData and stamps the session org", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const formData = quoteFormData(ids.clientA1, {
      serviceId: ids.serviceA,
      organizationId: ids.orgB,
      title: "Action A",
    });

    await assert.rejects(
      async () => createQuoteAction(slugA, {}, formData),
      (err) => isRedirect(err, `/app/${slugA}/quotes`),
    );

    const listed = await listQuotes(slugA, { status: "active" });
    const created = listed.find((q) => q.title === "Action A");
    assert.ok(created);
    ids.quoteAction = created.id;
    assert.equal(created.organizationId, ids.orgA);
    assert.equal(created.clientId, ids.clientA1);
    assert.notEqual(created.organizationId, ids.orgB);

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    const listB = await listQuotes(slugB, { status: "active" });
    assert.equal(listB.some((q) => q.id === ids.quoteAction), false);
  });

  it("only a draft can be edited; accept creates a contract and no finance", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });

    const updated = await updateQuote(
      slugA,
      ids.quoteA,
      quoteFields(ids.clientA1, { title: "Casamento Ana (editado)" }),
    );
    assert.equal(updated.ok, true);
    const afterEdit = await getQuote(slugA, ids.quoteA);
    assert.equal(afterEdit.quote.title, "Casamento Ana (editado)");
    assert.equal(afterEdit.quote.status, "draft");
    assert.equal(afterEdit.quote.number, 1);

    const created = await createQuote(slugA, quoteFields(ids.clientA1, { title: "Para enviar" }));
    assert.equal(created.ok, true);
    if (!created.ok) return;
    ids.quoteSent = created.id;

    const sent = await sendQuote(slugA, ids.quoteSent);
    assert.equal(sent.ok, true);
    const sentRow = await getQuote(slugA, ids.quoteSent);
    assert.equal(sentRow.quote.status, "sent");
    assert.ok(sentRow.quote.sentAt);

    const blocked = await updateQuote(slugA, ids.quoteSent, quoteFields(ids.clientA1, { title: "hack" }));
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.error, "Só é possível editar um orçamento em rascunho");
    const unchanged = await getQuote(slugA, ids.quoteSent);
    assert.equal(unchanged.quote.title, "Para enviar");

    const accepted = await acceptQuote(slugA, ids.quoteSent);
    assert.equal(accepted.ok, true);
    const acceptedRow = await getQuote(slugA, ids.quoteSent);
    assert.equal(acceptedRow.quote.status, "accepted");
    assert.ok(acceptedRow.quote.acceptedAt);

    const contract = await getContractForQuote(slugA, ids.quoteSent);
    assert.ok(contract, "accept must create a non-cancelled contract in the same transaction");
    assert.equal(contract.quoteId, ids.quoteSent);
    assert.equal(contract.organizationId, ids.orgA);
    assert.equal(contract.clientId, ids.clientA1);
    assert.equal(contract.status, "draft");

    const financeRows = await db
      .select({ id: receivables.id })
      .from(receivables)
      .where(eq(receivables.quoteId, ids.quoteSent));
    assert.equal(financeRows.length, 0, "accept must not create receivables");
  });

  it("archiveQuote only allows draft or rejected quotes", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });

    const archiveAccepted = await archiveQuote(slugA, ids.quoteSent);
    assert.equal(archiveAccepted.ok, false);
    if (!archiveAccepted.ok) {
      assert.equal(archiveAccepted.error, "Só é possível arquivar um orçamento em rascunho ou recusado");
    }
    const stillAccepted = await getQuote(slugA, ids.quoteSent);
    assert.equal(stillAccepted.quote.archivedAt, null);
    assert.equal(stillAccepted.quote.status, "accepted");

    const rejectedCreate = await createQuote(slugA, quoteFields(ids.clientA1, { title: "Para recusar" }));
    assert.equal(rejectedCreate.ok, true);
    if (!rejectedCreate.ok) return;
    ids.quoteRejected = rejectedCreate.id;
    assert.equal((await sendQuote(slugA, ids.quoteRejected)).ok, true);

    const archiveSent = await archiveQuote(slugA, ids.quoteRejected);
    assert.equal(archiveSent.ok, false);

    assert.equal((await rejectQuote(slugA, ids.quoteRejected)).ok, true);
    const archivedRejected = await archiveQuote(slugA, ids.quoteRejected);
    assert.equal(archivedRejected.ok, true);
    const rejectedRow = await getQuote(slugA, ids.quoteRejected);
    assert.ok(rejectedRow.quote.archivedAt);
    assert.equal(rejectedRow.quote.status, "rejected");
    const active = await listQuotes(slugA, { status: "active" });
    assert.equal(active.some((q) => q.id === ids.quoteRejected), false);
    const hidden = await listQuotes(slugA, { status: "archived" });
    assert.ok(hidden.some((q) => q.id === ids.quoteRejected));

    const archivedDraft = await archiveQuote(slugA, ids.quoteA);
    assert.equal(archivedDraft.ok, true);
    const restored = await restoreQuote(slugA, ids.quoteA);
    assert.equal(restored.id, ids.quoteA);
    const draftAgain = await getQuote(slugA, ids.quoteA);
    assert.equal(draftAgain.quote.archivedAt, null);
  });

  it("listQuotesForClient only returns that client's quotes in the session org", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });

    const created = await createQuote(slugA, quoteFields(ids.clientA2, { title: "Orçamento do cliente A2" }));
    assert.equal(created.ok, true);
    if (!created.ok) return;
    ids.quoteA2 = created.id;

    const forA1 = await listQuotesForClient(slugA, ids.clientA1);
    assert.ok(forA1.length >= 1);
    assert.equal(forA1.every((q) => q.organizationId === ids.orgA), true);
    assert.equal(forA1.every((q) => q.clientId === ids.clientA1), true);
    assert.ok(forA1.some((q) => q.id === ids.quoteA));
    assert.equal(forA1.some((q) => q.id === ids.quoteA2), false);
    assert.equal(forA1.some((q) => q.id === ids.quoteB), false);

    const forA2 = await listQuotesForClient(slugA, ids.clientA2);
    assert.ok(forA2.some((q) => q.id === ids.quoteA2));
    assert.equal(forA2.some((q) => q.id === ids.quoteA), false);

    const otherClientInOrgA = await listQuotesForClient(slugA, ids.clientB);
    assert.equal(otherClientInOrgA.length, 0);

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    const forB = await listQuotesForClient(slugB, ids.clientB);
    assert.ok(forB.some((q) => q.id === ids.quoteB));
    assert.equal(forB.some((q) => q.id === ids.quoteA), false);
    const bLookingAtA = await listQuotesForClient(slugB, ids.clientA1);
    assert.equal(bLookingAtA.length, 0);
    await assert.rejects(async () => listQuotesForClient(slugA, ids.clientA1), isNotFound);
    await assert.rejects(async () => listQuotesForClient(slugB, "not-a-uuid"), isNotFound);
  });
});
