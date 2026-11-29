/**
 * Integration: finance data layer against Neon DEV.
 * Real list/get/update/markPaid/undo/cancel + requireOrg; auth mocked.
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
  exports: { revalidatePath: () => undefined },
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

describe("finance data layer (integration, neon dev)", { concurrency: false }, async () => {
  const runId = `${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`;
  const prefix = `fin-${runId}`;
  const emailA = `${prefix}-owner-a@luna-fin.test`;
  const emailB = `${prefix}-owner-b@luna-fin.test`;
  const slugA = `${prefix}-orga`;
  const slugB = `${prefix}-orgb`;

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
    recAOverdue: "" as string,
    recAFuture: "" as string,
    recAPaid: "" as string,
    recB: "" as string,
  };

  const { db } = await import("@/db");
  const schema = await import("@/db/schema");
  const { eq, or, like, inArray } = await import("drizzle-orm");
  const { createQuote, sendQuote, acceptQuote } = await import("@/lib/quotes");
  const {
    saveDefaultTemplate,
    getContractForQuote,
    getContract,
    sendContract,
    markContractSigned,
    cancelContract,
  } = await import("@/lib/contracts");
  const {
    listReceivables,
    listReceivablesForClient,
    getReceivable,
    updateReceivableDueDate,
    markReceivablePaid,
    undoReceivablePaid,
    cancelReceivable,
    createReceivablesForSignedContract,
    cancelPendingReceivablesForContract,
    listReceivablesForPage,
    listReceivableClientOptions,
    summarizeReceivables,
    summarizeReceivableRows,
    loadReceivableAnalytics,
  } = await import("@/lib/finance");
  const { buildMonthlyAnalytics } = await import("@/lib/finance/analytics");
  const { todayDateOnly } = await import("@/lib/finance/status");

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
    const contract = await getContractForQuote(slug, created.id);
    assert.ok(contract, "accept must create a contract");
    return { quoteId: created.id, contract };
  }

  before(async () => {
    assertDevOnly();
    await cleanupFixtures();

    const inserted = await db
      .insert(users)
      .values([
        { email: emailA, name: "Fin Owner A", sessionVersion: 0 },
        { email: emailB, name: "Fin Owner B", sessionVersion: 0 },
      ])
      .returning({ id: users.id, email: users.email });
    const byEmail = Object.fromEntries(inserted.map((u) => [u.email, u.id]));
    ids.ownerA = byEmail[emailA]!;
    ids.ownerB = byEmail[emailB]!;

    const [orgA] = await db
      .insert(organizations)
      .values({ name: `Fin Org A ${runId}`, slug: slugA })
      .returning({ id: organizations.id });
    const [orgB] = await db
      .insert(organizations)
      .values({ name: `Fin Org B ${runId}`, slug: slugB })
      .returning({ id: organizations.id });
    ids.orgA = orgA!.id;
    ids.orgB = orgB!.id;

    await db.insert(organizationMembers).values([
      { organizationId: ids.orgA, userId: ids.ownerA, role: "owner" },
      { organizationId: ids.orgB, userId: ids.ownerB, role: "owner" },
    ]);

    const [clientA] = await db
      .insert(clients)
      .values({ organizationId: ids.orgA, name: "Cliente A", type: "person" })
      .returning({ id: clients.id });
    const [clientB] = await db
      .insert(clients)
      .values({ organizationId: ids.orgB, name: "Cliente B", type: "person" })
      .returning({ id: clients.id });
    ids.clientA = clientA!.id;
    ids.clientB = clientB!.id;

    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    assert.equal((await saveDefaultTemplate(slugA, templateFields())).ok, true);
    const createdA = await acceptNewQuote(slugA, ids.clientA, "Orçamento A financeiro");
    ids.quoteA = createdA.quoteId;
    ids.contractA = createdA.contract.id;

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    assert.equal((await saveDefaultTemplate(slugB, templateFields({ name: "Modelo B" }))).ok, true);
    const createdB = await acceptNewQuote(slugB, ids.clientB, "Orçamento B financeiro");
    ids.quoteB = createdB.quoteId;
    ids.contractB = createdB.contract.id;

    const [recAOverdue] = await db
      .insert(receivables)
      .values({
        organizationId: ids.orgA,
        clientId: ids.clientA,
        contractId: ids.contractA,
        quoteId: ids.quoteA,
        label: "Reserva",
        position: 1,
        amountCents: 45_000,
        dueDate: "2020-01-15",
        status: "pending",
      })
      .returning({ id: receivables.id });
    const [recAFuture] = await db
      .insert(receivables)
      .values({
        organizationId: ids.orgA,
        clientId: ids.clientA,
        contractId: ids.contractA,
        quoteId: ids.quoteA,
        label: "Saldo",
        position: 2,
        amountCents: 105_000,
        dueDate: "2028-12-20",
        status: "pending",
      })
      .returning({ id: receivables.id });
    const [recAPaid] = await db
      .insert(receivables)
      .values({
        organizationId: ids.orgA,
        clientId: ids.clientA,
        contractId: ids.contractA,
        quoteId: ids.quoteA,
        label: "Extra",
        position: 3,
        amountCents: 10_000,
        dueDate: "2026-06-01",
        status: "paid",
        paidAt: new Date(),
        paymentMethod: "pix",
      })
      .returning({ id: receivables.id });
    const [recB] = await db
      .insert(receivables)
      .values({
        organizationId: ids.orgB,
        clientId: ids.clientB,
        contractId: ids.contractB,
        quoteId: ids.quoteB,
        label: "Total",
        position: 1,
        amountCents: 80_000,
        dueDate: "2027-01-10",
        status: "pending",
      })
      .returning({ id: receivables.id });
    ids.recAOverdue = recAOverdue!.id;
    ids.recAFuture = recAFuture!.id;
    ids.recAPaid = recAPaid!.id;
    ids.recB = recB!.id;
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

  it("same-org list/get return only that org's receivables, with overdue and client filters", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const all = await listReceivables(slugA);
    assert.equal(all.length, 3);
    assert.equal(all.every((row) => row.organizationId === ids.orgA), true);
    assert.equal(all.some((row) => row.id === ids.recB), false);

    const overdue = await listReceivables(slugA, { overdue: true });
    assert.deepEqual(overdue.map((row) => row.id), [ids.recAOverdue]);

    const forClient = await listReceivablesForClient(slugA, ids.clientA);
    assert.equal(forClient.length, 3);

    const row = await getReceivable(slugA, ids.recAFuture);
    assert.equal(row.label, "Saldo");
    assert.equal(row.amountCents, 105_000);
    assert.equal(row.status, "pending");
  });

  it("foreign or invalid ids are notFound and do not change the other org's row", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    await assert.rejects(async () => getReceivable(slugA, ids.recB), isNotFound);
    await assert.rejects(async () => getReceivable(slugA, INVALID_ID), isNotFound);
    await assert.rejects(async () => listReceivablesForClient(slugA, INVALID_ID), isNotFound);
    const listedB = await listReceivablesForClient(slugA, ids.clientB);
    assert.equal(listedB.length, 0);

    await assert.rejects(async () => getReceivable(slugB, ids.recAFuture), isNotFound);
    await assert.rejects(
      async () => updateReceivableDueDate(slugA, ids.recB, { dueDate: "2029-01-01" }),
      isNotFound,
    );

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    const still = await getReceivable(slugB, ids.recB);
    assert.equal(still.dueDate, "2027-01-10");
    assert.equal(still.status, "pending");
  });

  it("updateDueDate / markPaid / undoPaid / cancel work in-org and reject illegal transitions", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });

    const due = await updateReceivableDueDate(slugA, ids.recAFuture, { dueDate: "2028-11-01" });
    assert.equal(due.ok, true);
    assert.equal((await getReceivable(slugA, ids.recAFuture)).dueDate, "2028-11-01");

    const cannotEditPaid = await updateReceivableDueDate(slugA, ids.recAPaid, { dueDate: "2028-01-01" });
    assert.equal(cannotEditPaid.ok, false);
    if (!cannotEditPaid.ok) {
      assert.match(cannotEditPaid.error, /pendente/);
    }
    assert.equal((await getReceivable(slugA, ids.recAPaid)).dueDate, "2026-06-01");

    const paid = await markReceivablePaid(slugA, ids.recAFuture, { paymentMethod: "pix" });
    assert.equal(paid.ok, true);
    const afterPaid = await getReceivable(slugA, ids.recAFuture);
    assert.equal(afterPaid.status, "paid");
    assert.equal(afterPaid.paymentMethod, "pix");
    assert.ok(afterPaid.paidAt);

    const cannotCancelPaid = await cancelReceivable(slugA, ids.recAFuture);
    assert.equal(cannotCancelPaid.ok, false);
    assert.equal((await getReceivable(slugA, ids.recAFuture)).status, "paid");

    const undone = await undoReceivablePaid(slugA, ids.recAFuture);
    assert.equal(undone.ok, true);
    const afterUndo = await getReceivable(slugA, ids.recAFuture);
    assert.equal(afterUndo.status, "pending");
    assert.equal(afterUndo.paidAt, null);
    assert.equal(afterUndo.paymentMethod, null);

    const cannotUndoPending = await undoReceivablePaid(slugA, ids.recAFuture);
    assert.equal(cannotUndoPending.ok, false);

    const cancelled = await cancelReceivable(slugA, ids.recAOverdue);
    assert.equal(cancelled.ok, true);
    const afterCancel = await getReceivable(slugA, ids.recAOverdue);
    assert.equal(afterCancel.status, "cancelled");
    assert.ok(afterCancel.cancelledAt);

    const rejectedOrgId = await markReceivablePaid(slugA, ids.recAFuture, {
      paymentMethod: "pix",
      organizationId: ids.orgB,
    });
    assert.equal(rejectedOrgId.ok, false);
  });

  async function signFreshContract(slug, clientId, title) {
    const created = await acceptNewQuote(slug, clientId, title);
    assert.equal((await sendContract(slug, created.contract.id)).ok, true);
    const signed = await markContractSigned(slug, created.contract.id);
    assert.equal(signed.ok, true, signed.ok ? undefined : signed.error);
    const { contract } = await getContract(slug, created.contract.id);
    return { quoteId: created.quoteId, contract };
  }

  it("generates receivables from the signed contract snapshot", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    await db
      .insert(organizationCommercialSettings)
      .values({
        organizationId: ids.orgA,
        reservationPercent: 30,
        cashDiscountPercent: 5,
      })
      .onConflictDoUpdate({
        target: organizationCommercialSettings.organizationId,
        set: { reservationPercent: 30, cashDiscountPercent: 5 },
      });

    const { contract } = await signFreshContract(slugA, ids.clientA, "Contrato para gerar parcelas");
    assert.equal(contract.status, "signed");
    assert.ok(contract.signedAt);
    assert.equal(contract.totalCents, 150_000);
    assert.equal(contract.reservationCents, 45_000);
    assert.equal(contract.eventDate, "2026-12-20");

    const rows = await listReceivables(slugA, { contractId: contract.id });
    const signingDay = todayDateOnly(contract.signedAt);
    assert.equal(rows.length, 2);
    assert.deepEqual(
      rows.map((r) => ({
        label: r.label,
        position: r.position,
        amountCents: r.amountCents,
        dueDate: r.dueDate,
        status: r.status,
      })),
      [
        {
          label: "Reserva",
          position: 1,
          amountCents: 45_000,
          dueDate: signingDay,
          status: "pending",
        },
        {
          label: "Saldo",
          position: 2,
          amountCents: 105_000,
          dueDate: "2026-12-20",
          status: "pending",
        },
      ],
    );
    assert.equal(
      rows.reduce((sum, row) => sum + row.amountCents, 0),
      contract.totalCents,
    );
  });

  it("does not duplicate receivables when generation runs again", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const { contract } = await signFreshContract(slugA, ids.clientA, "Contrato idempotente");
    const first = await listReceivables(slugA, { contractId: contract.id });
    assert.ok(first.length > 0);

    const again = await createReceivablesForSignedContract(slugA, contract.id, new Date());
    assert.equal(again.ok, true);
    if (again.ok) assert.equal(again.created, 0);

    const second = await listReceivables(slugA, { contractId: contract.id });
    assert.equal(second.length, first.length);
    assert.deepEqual(
      second.map((r) => r.id).sort(),
      first.map((r) => r.id).sort(),
    );
  });

  it("cancels only pending receivables; paid ones stay paid", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const { contract } = await signFreshContract(slugA, ids.clientA, "Contrato cancelar pendentes");
    const rows = await listReceivables(slugA, { contractId: contract.id });
    assert.ok(rows.length >= 2, "need reserva + saldo");
    const reserva = rows.find((r) => r.label === "Reserva");
    const saldo = rows.find((r) => r.label === "Saldo");
    assert.ok(reserva && saldo);

    const paid = await markReceivablePaid(slugA, reserva.id, { paymentMethod: "pix" });
    assert.equal(paid.ok, true);

    const cancelled = await cancelPendingReceivablesForContract(slugA, contract.id);
    assert.equal(cancelled.ok, true);
    if (cancelled.ok) assert.equal(cancelled.cancelled, 1);

    const afterReserva = await getReceivable(slugA, reserva.id);
    assert.equal(afterReserva.status, "paid");
    assert.equal(afterReserva.paymentMethod, "pix");

    const afterSaldo = await getReceivable(slugA, saldo.id);
    assert.equal(afterSaldo.status, "cancelled");
    assert.ok(afterSaldo.cancelledAt);

    // cancelContract on a sent (not signed) contract also cancels only pending rows
    const pendingOnly = await acceptNewQuote(slugA, ids.clientA, "Enviado com parcelas manuais");
    assert.equal((await sendContract(slugA, pendingOnly.contract.id)).ok, true);
    const [manualPending] = await db
      .insert(receivables)
      .values({
        organizationId: ids.orgA,
        clientId: ids.clientA,
        contractId: pendingOnly.contract.id,
        quoteId: pendingOnly.quoteId,
        label: "Reserva",
        position: 1,
        amountCents: 45_000,
        dueDate: "2026-12-01",
        status: "pending",
      })
      .returning({ id: receivables.id });
    const [manualPaid] = await db
      .insert(receivables)
      .values({
        organizationId: ids.orgA,
        clientId: ids.clientA,
        contractId: pendingOnly.contract.id,
        quoteId: pendingOnly.quoteId,
        label: "Saldo",
        position: 2,
        amountCents: 105_000,
        dueDate: "2026-12-20",
        status: "paid",
        paymentMethod: "transfer",
        paidAt: new Date(),
      })
      .returning({ id: receivables.id });

    const cancelledSent = await cancelContract(slugA, pendingOnly.contract.id);
    assert.equal(cancelledSent.ok, true);
    assert.equal((await getReceivable(slugA, manualPending.id)).status, "cancelled");
    assert.equal((await getReceivable(slugA, manualPaid.id)).status, "paid");
  });

  it("does not leak signed-contract receivables across organizations", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const { contract } = await signFreshContract(slugA, ids.clientA, "Contrato isolado org A");
    const rowsA = await listReceivables(slugA, { contractId: contract.id });
    assert.ok(rowsA.length > 0);
    const firstId = rowsA[0].id;

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    const listB = await listReceivables(slugB, { contractId: contract.id });
    assert.equal(listB.length, 0);
    await assert.rejects(async () => getReceivable(slugB, firstId), isNotFound);
    await assert.rejects(
      async () => createReceivablesForSignedContract(slugB, contract.id, new Date()),
      isNotFound,
    );
    const cancelledForeign = await cancelPendingReceivablesForContract(slugB, contract.id);
    assert.equal(cancelledForeign.ok, true);
    if (cancelledForeign.ok) assert.equal(cancelledForeign.cancelled, 0);

    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const stillA = await listReceivables(slugA, { contractId: contract.id });
    assert.equal(stillA.length, rowsA.length);
    assert.equal(stillA.every((r) => r.status === "pending"), true);
  });

  it("summarizeReceivables and listReceivablesForPage stay in-org", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const paidThisMonthA = await acceptNewQuote(slugA, ids.clientA, "Totais org A pago");
    assert.equal((await sendContract(slugA, paidThisMonthA.contract.id)).ok, true);
    const [rowA] = await db
      .insert(receivables)
      .values({
        organizationId: ids.orgA,
        clientId: ids.clientA,
        contractId: paidThisMonthA.contract.id,
        quoteId: paidThisMonthA.quoteId,
        label: "Reserva",
        position: 1,
        amountCents: 12_345,
        dueDate: "2026-11-10",
        status: "paid",
        paymentMethod: "pix",
        paidAt: new Date(),
      })
      .returning({ id: receivables.id });
    assert.ok(rowA);

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    const paidThisMonthB = await acceptNewQuote(slugB, ids.clientB, "Totais org B pago");
    assert.equal((await sendContract(slugB, paidThisMonthB.contract.id)).ok, true);
    const [rowB] = await db
      .insert(receivables)
      .values({
        organizationId: ids.orgB,
        clientId: ids.clientB,
        contractId: paidThisMonthB.contract.id,
        quoteId: paidThisMonthB.quoteId,
        label: "Reserva",
        position: 1,
        amountCents: 98_765,
        dueDate: "2026-11-10",
        status: "paid",
        paymentMethod: "transfer",
        paidAt: new Date(),
      })
      .returning({ id: receivables.id });
    assert.ok(rowB);

    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const rowsA = await listReceivables(slugA);
    const totalsA = await summarizeReceivables(slugA);
    assert.deepEqual(totalsA, summarizeReceivableRows(rowsA));
    assert.equal(rowsA.some((r) => r.id === rowA.id), true);
    assert.equal(rowsA.some((r) => r.id === rowB.id), false);
    assert.ok(totalsA.receivedThisMonthCents >= 12_345);
    assert.equal(
      rowsA.filter((r) => r.id === rowA.id).reduce((sum, r) => sum + r.amountCents, 0),
      12_345,
    );
    assert.equal(
      totalsA.receivedThisMonthCents,
      summarizeReceivableRows(rowsA).receivedThisMonthCents,
    );

    const pageA = await listReceivablesForPage(slugA, { contractId: paidThisMonthA.contract.id });
    assert.equal(pageA.length, 1);
    assert.equal(pageA[0]!.id, rowA.id);
    assert.equal(pageA[0]!.clientName, "Cliente A");
    assert.equal(pageA[0]!.contractNumber, paidThisMonthA.contract.number);
    assert.equal(pageA[0]!.amountCents, 12_345);

    const optionsA = await listReceivableClientOptions(slugA);
    assert.equal(optionsA.some((c) => c.id === ids.clientA && c.name === "Cliente A"), true);
    assert.equal(optionsA.some((c) => c.id === ids.clientB), false);

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    const rowsB = await listReceivables(slugB);
    const totalsB = await summarizeReceivables(slugB);
    assert.deepEqual(totalsB, summarizeReceivableRows(rowsB));
    assert.equal(rowsB.some((r) => r.id === rowB.id), true);
    assert.equal(rowsB.some((r) => r.id === rowA.id), false);
    assert.ok(totalsB.receivedThisMonthCents >= 98_765);
    assert.equal(
      rowsB.filter((r) => r.id === rowB.id).reduce((sum, r) => sum + r.amountCents, 0),
      98_765,
    );

    const pageBForContractA = await listReceivablesForPage(slugB, { contractId: paidThisMonthA.contract.id });
    assert.equal(pageBForContractA.length, 0);

    const optionsB = await listReceivableClientOptions(slugB);
    assert.equal(optionsB.some((c) => c.id === ids.clientB && c.name === "Cliente B"), true);
    assert.equal(optionsB.some((c) => c.id === ids.clientA), false);
  });

  it("loadReceivableAnalytics stays in-org", async () => {
    const now = new Date();

    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const paidA = await acceptNewQuote(slugA, ids.clientA, "Analytics org A");
    assert.equal((await sendContract(slugA, paidA.contract.id)).ok, true);
    const [rowA] = await db
      .insert(receivables)
      .values({
        organizationId: ids.orgA,
        clientId: ids.clientA,
        contractId: paidA.contract.id,
        quoteId: paidA.quoteId,
        label: "Reserva",
        position: 1,
        amountCents: 11_111,
        dueDate: "2026-11-10",
        status: "paid",
        paymentMethod: "pix",
        paidAt: now,
      })
      .returning({ id: receivables.id });
    assert.ok(rowA);

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    const paidB = await acceptNewQuote(slugB, ids.clientB, "Analytics org B");
    assert.equal((await sendContract(slugB, paidB.contract.id)).ok, true);
    const [rowB] = await db
      .insert(receivables)
      .values({
        organizationId: ids.orgB,
        clientId: ids.clientB,
        contractId: paidB.contract.id,
        quoteId: paidB.quoteId,
        label: "Reserva",
        position: 1,
        amountCents: 88_888,
        dueDate: "2026-11-10",
        status: "paid",
        paymentMethod: "transfer",
        paidAt: now,
      })
      .returning({ id: receivables.id });
    assert.ok(rowB);

    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const analyticsA = await loadReceivableAnalytics(slugA, "6", now);
    const rowsA = await listReceivablesForPage(slugA);
    assert.equal(analyticsA.period, "6");
    assert.deepEqual(analyticsA.months, buildMonthlyAnalytics(rowsA, analyticsA.monthKeys, now));
    assert.equal(rowsA.some((r) => r.id === rowA.id), true);
    assert.equal(rowsA.some((r) => r.id === rowB.id), false);
    const receivedA = analyticsA.months.reduce((sum, month) => sum + month.receivedCents, 0);
    assert.ok(receivedA >= 11_111);
    assert.equal(
      analyticsA.byClient.some((item) => item.clientId === ids.clientA && item.clientName === "Cliente A"),
      true,
    );
    assert.equal(analyticsA.byClient.some((item) => item.clientId === ids.clientB), false);

    const fallback = await loadReceivableAnalytics(slugA, "nope", now);
    assert.equal(fallback.period, "6");

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    const analyticsB = await loadReceivableAnalytics(slugB, "6", now);
    const rowsB = await listReceivablesForPage(slugB);
    assert.deepEqual(analyticsB.months, buildMonthlyAnalytics(rowsB, analyticsB.monthKeys, now));
    assert.equal(rowsB.some((r) => r.id === rowB.id), true);
    assert.equal(rowsB.some((r) => r.id === rowA.id), false);
    const receivedB = analyticsB.months.reduce((sum, month) => sum + month.receivedCents, 0);
    assert.ok(receivedB >= 88_888);
    assert.equal(
      analyticsB.byClient.some((item) => item.clientId === ids.clientB && item.clientName === "Cliente B"),
      true,
    );
    assert.equal(analyticsB.byClient.some((item) => item.clientId === ids.clientA), false);
  });
});
