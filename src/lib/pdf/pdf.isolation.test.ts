/**
 * Integration: PDF data layer and download routes against Neon DEV.
 * Temporary orgs only — does not touch luna-teste.
 * Auth is mocked; requireOrg and org-scoped queries are real.
 */
import { after, before, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { config as loadEnv } from "dotenv";

const realReact = createRequire(import.meta.url)("react");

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
  exports: {
    ...realReact,
    cache: (fn: unknown) => fn,
  },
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
mock.module("next/server", {
  exports: {
    connection: async () => undefined,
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
    eventDate: "2026-12-20",
    notes: "Observações do orçamento",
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

function templateFields(overrides: Record<string, unknown> = {}) {
  return {
    name: "Modelo padrão",
    clauses: [
      { title: "Partes", body: "Este contrato é firmado com {{cliente}}." },
      {
        title: "Valor e data",
        body: "O valor total é {{valor_total}}, para o evento em {{ data_evento }}.",
      },
    ],
    ...overrides,
  };
}

const INVALID_ID = "not-a-uuid";
const MISSING_UUID = "00000000-0000-4000-8000-000000000000";

describe("pdf data layer and routes (integration, neon dev)", { concurrency: false }, async () => {
  const runId = `${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`;
  const prefix = `pdf-${runId}`;
  const emailA = `${prefix}-owner-a@luna-pdf.test`;
  const emailB = `${prefix}-owner-b@luna-pdf.test`;
  const slugA = `${prefix}-orga`;
  const slugB = `${prefix}-orgb`;
  const orgNameA = `Pdf Org A ${runId}`;
  const orgNameB = `Pdf Org B ${runId}`;

  const ids = {
    ownerA: "" as string,
    ownerB: "" as string,
    orgA: "" as string,
    orgB: "" as string,
    clientA: "" as string,
    clientB: "" as string,
    quoteA: "" as string,
    quoteB: "" as string,
    contractA: "" as string,
    contractB: "" as string,
    quoteANumber: 0,
    quoteBNumber: 0,
  };

  const { db } = await import("@/db");
  const schema = await import("@/db/schema");
  const { eq, or, like, inArray } = await import("drizzle-orm");
  const { getClient } = await import("@/lib/clients");
  const { createQuote, sendQuote, acceptQuote, getQuote } = await import("@/lib/quotes");
  const { saveDefaultTemplate, getContract, getContractForQuote, getSourceQuoteNumber } = await import("@/lib/contracts");
  const { GET: getQuotePdf } = await import("@/app/app/[org]/quotes/[quoteId]/pdf/route");
  const { GET: getContractPdf } = await import("@/app/app/[org]/contracts/[contractId]/pdf/route");
  const { buildPdfFilename } = await import("@/lib/pdf/filename");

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
      await db
        .delete(contractTemplateClauses)
        .where(inArray(contractTemplateClauses.organizationId, orgIds));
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

  async function acceptNewQuote(slug: string, clientId: string, title: string) {
    const created = await createQuote(slug, quoteFields(clientId, { title }));
    assert.equal(created.ok, true, created.ok ? undefined : created.error);
    if (!created.ok) throw new Error(created.error);
    assert.equal((await sendQuote(slug, created.id)).ok, true);
    const accepted = await acceptQuote(slug, created.id);
    assert.equal(accepted.ok, true, accepted.ok ? undefined : accepted.error);
    if (!accepted.ok) throw new Error(accepted.error);
    const { quote } = await getQuote(slug, created.id);
    return { quoteId: created.id, quoteNumber: quote.number };
  }

  before(async () => {
    assertDevOnly();
    await cleanupFixtures();

    const inserted = await db
      .insert(users)
      .values([
        { email: emailA, name: "Pdf Owner A", sessionVersion: 0 },
        { email: emailB, name: "Pdf Owner B", sessionVersion: 0 },
      ])
      .returning({ id: users.id, email: users.email });
    const byEmail = Object.fromEntries(inserted.map((u) => [u.email, u.id]));
    ids.ownerA = byEmail[emailA]!;
    ids.ownerB = byEmail[emailB]!;

    const [orgA] = await db
      .insert(organizations)
      .values({ name: orgNameA, slug: slugA })
      .returning({ id: organizations.id });
    const [orgB] = await db
      .insert(organizations)
      .values({ name: orgNameB, slug: slugB })
      .returning({ id: organizations.id });
    ids.orgA = orgA!.id;
    ids.orgB = orgB!.id;

    await db.insert(organizationMembers).values([
      { organizationId: ids.orgA, userId: ids.ownerA, role: "owner" },
      { organizationId: ids.orgB, userId: ids.ownerB, role: "owner" },
    ]);

    const [clientA] = await db
      .insert(clients)
      .values({ organizationId: ids.orgA, name: "Maria Souza", type: "person" })
      .returning({ id: clients.id });
    const [clientB] = await db
      .insert(clients)
      .values({ organizationId: ids.orgB, name: "Cliente B", type: "person" })
      .returning({ id: clients.id });
    ids.clientA = clientA!.id;
    ids.clientB = clientB!.id;

    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    assert.equal((await saveDefaultTemplate(slugA, templateFields())).ok, true);
    const createdA = await acceptNewQuote(slugA, ids.clientA, "Orçamento A PDF");
    ids.quoteA = createdA.quoteId;
    ids.quoteANumber = createdA.quoteNumber;
    const openA = await getContractForQuote(slugA, ids.quoteA);
    assert.ok(openA, "accept must create a contract in org A");
    ids.contractA = openA.id;

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    assert.equal((await saveDefaultTemplate(slugB, templateFields({ name: "Modelo B" }))).ok, true);
    const createdB = await acceptNewQuote(slugB, ids.clientB, "Orçamento B PDF");
    ids.quoteB = createdB.quoteId;
    ids.quoteBNumber = createdB.quoteNumber;
    const openB = await getContractForQuote(slugB, ids.quoteB);
    assert.ok(openB, "accept must create a contract in org B");
    ids.contractB = openB.id;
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

  it("same-org getQuote/getClient return the quote, items and live client", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const { quote, items } = await getQuote(slugA, ids.quoteA);
    assert.equal(quote.organizationId, ids.orgA);
    assert.equal(quote.clientId, ids.clientA);
    assert.equal(quote.number, ids.quoteANumber);
    assert.equal(quote.title, "Orçamento A PDF");
    assert.equal(items.length, 1);
    assert.equal(items[0]!.name, "MADELEINE");
    assert.equal(items[0]!.organizationId, ids.orgA);

    const client = await getClient(slugA, quote.clientId);
    assert.equal(client.id, ids.clientA);
    assert.equal(client.organizationId, ids.orgA);
    assert.equal(client.name, "Maria Souza");
  });

  it("same-org getContract/getSourceQuoteNumber return clauses and the source quote number", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const { contract, clauses } = await getContract(slugA, ids.contractA);
    assert.equal(contract.organizationId, ids.orgA);
    assert.equal(contract.quoteId, ids.quoteA);
    assert.equal(contract.clientNameSnapshot, "Maria Souza");
    assert.ok(clauses.length >= 2);
    assert.equal(clauses.every((clause) => clause.organizationId === ids.orgA), true);

    const sourceNumber = await getSourceQuoteNumber(slugA, contract.quoteId);
    assert.equal(sourceNumber, ids.quoteANumber);
  });

  it("foreign org ids are hidden: getQuote/getClient/getContract notFound, getSourceQuoteNumber null", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    await assert.rejects(async () => getQuote(slugA, ids.quoteB), isNotFound);
    await assert.rejects(async () => getClient(slugA, ids.clientB), isNotFound);
    await assert.rejects(async () => getContract(slugA, ids.contractB), isNotFound);
    assert.equal(await getSourceQuoteNumber(slugA, ids.quoteB), null);

    // Owner A is not a member of org B: requireOrg notFound even with an org-A id.
    await assert.rejects(async () => getQuote(slugB, ids.quoteA), isNotFound);
    await assert.rejects(async () => getClient(slugB, ids.clientA), isNotFound);
    await assert.rejects(async () => getContract(slugB, ids.contractA), isNotFound);
    await assert.rejects(async () => getSourceQuoteNumber(slugB, ids.quoteA), isNotFound);
  });

  it("invalid or missing UUIDs are not-found (getSourceQuoteNumber returns null)", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    await assert.rejects(async () => getQuote(slugA, INVALID_ID), isNotFound);
    await assert.rejects(async () => getQuote(slugA, MISSING_UUID), isNotFound);
    await assert.rejects(async () => getClient(slugA, INVALID_ID), isNotFound);
    await assert.rejects(async () => getClient(slugA, MISSING_UUID), isNotFound);
    await assert.rejects(async () => getContract(slugA, INVALID_ID), isNotFound);
    await assert.rejects(async () => getContract(slugA, MISSING_UUID), isNotFound);
    assert.equal(await getSourceQuoteNumber(slugA, INVALID_ID), null);
    assert.equal(await getSourceQuoteNumber(slugA, MISSING_UUID), null);
  });

  it("PDF routes require auth and hide foreign or invalid ids", async () => {
    const request = new Request("http://localhost/pdf");

    sessionBox.current = null;
    await assert.rejects(
      async () =>
        getQuotePdf(request, { params: Promise.resolve({ org: slugA, quoteId: ids.quoteA }) }),
      (err) => isRedirect(err, "/login"),
    );
    await assert.rejects(
      async () =>
        getContractPdf(request, { params: Promise.resolve({ org: slugA, contractId: ids.contractA }) }),
      (err) => isRedirect(err, "/login"),
    );

    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    await assert.rejects(
      async () =>
        getQuotePdf(request, { params: Promise.resolve({ org: slugA, quoteId: ids.quoteB }) }),
      isNotFound,
    );
    await assert.rejects(
      async () =>
        getQuotePdf(request, { params: Promise.resolve({ org: slugA, quoteId: INVALID_ID }) }),
      isNotFound,
    );
    await assert.rejects(
      async () =>
        getContractPdf(request, { params: Promise.resolve({ org: slugA, contractId: ids.contractB }) }),
      isNotFound,
    );
    await assert.rejects(
      async () =>
        getContractPdf(request, { params: Promise.resolve({ org: slugA, contractId: INVALID_ID }) }),
      isNotFound,
    );
  });

  it("same-org PDF routes stream an attachment with the expected filename", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const request = new Request("http://localhost/pdf");

    const quoteRes = await getQuotePdf(request, {
      params: Promise.resolve({ org: slugA, quoteId: ids.quoteA }),
    });
    const quoteBuf = Buffer.from(await quoteRes.arrayBuffer());
    assert.equal(quoteRes.headers.get("Content-Type"), "application/pdf");
    assert.equal(
      quoteRes.headers.get("Content-Disposition"),
      `attachment; filename="${buildPdfFilename("orcamento", "Maria Souza", ids.quoteANumber)}"`,
    );
    assert.equal(quoteBuf.subarray(0, 5).toString(), "%PDF-");

    const { contract } = await getContract(slugA, ids.contractA);
    const contractRes = await getContractPdf(request, {
      params: Promise.resolve({ org: slugA, contractId: ids.contractA }),
    });
    const contractBuf = Buffer.from(await contractRes.arrayBuffer());
    assert.equal(contractRes.headers.get("Content-Type"), "application/pdf");
    assert.equal(
      contractRes.headers.get("Content-Disposition"),
      `attachment; filename="${buildPdfFilename("contrato", "Maria Souza", contract.number)}"`,
    );
    assert.equal(contractBuf.subarray(0, 5).toString(), "%PDF-");
  });
});
