/**
 * Integration: contracts data layer against Neon DEV.
 * Real template / create-from-quote / status / archive + requireOrg; auth mocked.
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

function draftFields(overrides: Record<string, unknown> = {}) {
  return {
    title: "Contrato editado",
    notes: "Notas do rascunho",
    clauses: [{ title: "Cláusula editada", body: "Texto editado para {{cliente}}." }],
    ...overrides,
  };
}

describe("contracts data layer (integration, neon dev)", { concurrency: false }, async () => {
  const runId = `${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`;
  const prefix = `ctr-${runId}`;
  const emailA = `${prefix}-owner-a@luna-ctr.test`;
  const emailB = `${prefix}-owner-b@luna-ctr.test`;
  const slugA = `${prefix}-orga`;
  const slugB = `${prefix}-orgb`;
  const orgNameA = `Ctr Org A ${runId}`;
  const orgNameB = `Ctr Org B ${runId}`;

  const ids = {
    ownerA: "" as string,
    ownerB: "" as string,
    orgA: "" as string,
    orgB: "" as string,
    clientA1: "" as string,
    clientA2: "" as string,
    clientB: "" as string,
  };

  const { db } = await import("@/db");
  const schema = await import("@/db/schema");
  const { eq, or, like, inArray } = await import("drizzle-orm");
  const { formatBRL } = await import("@/lib/money");
  const { createQuote, sendQuote, acceptQuote, getQuote } = await import("@/lib/quotes");
  const {
    getDefaultTemplate,
    saveDefaultTemplate,
    listContracts,
    getContract,
    getContractForQuote,
    getOpenContractsByQuoteIds,
    listContractsForClient,
    createContractFromQuote,
    updateContractDraft,
    sendContract,
    markContractSigned,
    cancelContract,
    archiveContract,
    restoreContract,
  } = await import("@/lib/contracts");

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

  async function acceptNewQuote(slug: string, clientId: string, overrides: Record<string, unknown> = {}) {
    const created = await createQuote(slug, quoteFields(clientId, overrides));
    assert.equal(created.ok, true);
    if (!created.ok) throw new Error(created.error);
    assert.equal((await sendQuote(slug, created.id)).ok, true);
    const accepted = await acceptQuote(slug, created.id);
    assert.equal(accepted.ok, true, accepted.ok ? undefined : accepted.error);
    if (!accepted.ok) throw new Error(accepted.error);
    const contract = await getContractForQuote(slug, created.id);
    assert.ok(contract, "accept must create a non-cancelled contract");
    return { quoteId: created.id, contract };
  }

  before(async () => {
    assertDevOnly();
    await cleanupFixtures();

    const inserted = await db
      .insert(users)
      .values([
        { email: emailA, name: "Ctr Owner A", sessionVersion: 0 },
        { email: emailB, name: "Ctr Owner B", sessionVersion: 0 },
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

  it("cross-org cannot list/get/edit contracts or the template (foreign id -> notFound)", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const saved = await saveDefaultTemplate(slugA, templateFields({ name: "Modelo da org A" }));
    assert.equal(saved.ok, true);
    const { quoteId, contract } = await acceptNewQuote(slugA, ids.clientA1, { title: "Orçamento A isolamento" });

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    await assert.rejects(async () => listContracts(slugA), isNotFound);
    await assert.rejects(async () => getContract(slugA, contract.id), isNotFound);
    await assert.rejects(async () => getContractForQuote(slugA, quoteId), isNotFound);
    await assert.rejects(async () => getOpenContractsByQuoteIds(slugA, [quoteId]), isNotFound);
    await assert.rejects(async () => listContractsForClient(slugA, ids.clientA1), isNotFound);
    await assert.rejects(async () => getDefaultTemplate(slugA), isNotFound);
    await assert.rejects(async () => saveDefaultTemplate(slugA, templateFields({ name: "Hack" })), isNotFound);
    await assert.rejects(async () => updateContractDraft(slugA, contract.id, draftFields()), isNotFound);
    await assert.rejects(async () => sendContract(slugA, contract.id), isNotFound);
    await assert.rejects(async () => markContractSigned(slugA, contract.id), isNotFound);
    await assert.rejects(async () => cancelContract(slugA, contract.id), isNotFound);
    await assert.rejects(async () => archiveContract(slugA, contract.id), isNotFound);
    await assert.rejects(async () => restoreContract(slugA, contract.id), isNotFound);
    await assert.rejects(async () => createContractFromQuote(slugA, quoteId), isNotFound);

    await assert.rejects(async () => getContract(slugB, contract.id), isNotFound);
    await assert.rejects(async () => updateContractDraft(slugB, contract.id, draftFields()), isNotFound);
    await assert.rejects(async () => sendContract(slugB, contract.id), isNotFound);
    await assert.rejects(async () => markContractSigned(slugB, contract.id), isNotFound);
    await assert.rejects(async () => cancelContract(slugB, contract.id), isNotFound);
    await assert.rejects(async () => archiveContract(slugB, contract.id), isNotFound);
    await assert.rejects(async () => restoreContract(slugB, contract.id), isNotFound);
    await assert.rejects(async () => createContractFromQuote(slugB, quoteId), isNotFound);
    await assert.rejects(async () => getContract(slugB, "not-a-uuid"), isNotFound);

    const listB = await listContracts(slugB, { archived: false });
    assert.equal(listB.some((row) => row.id === contract.id), false);
    // Valid foreign quote UUIDs are scoped to the session org, not leaked.
    const forQuoteB = await getContractForQuote(slugB, quoteId);
    assert.equal(forQuoteB, null);
    const openB = await getOpenContractsByQuoteIds(slugB, [quoteId]);
    assert.equal(openB[quoteId], undefined);
    const forClientB = await listContractsForClient(slugB, ids.clientA1);
    assert.equal(forClientB.length, 0);
    const templateB = await getDefaultTemplate(slugB);
    assert.equal(templateB, null);

    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const listA = await listContracts(slugA, { archived: false });
    assert.ok(listA.some((row) => row.id === contract.id));
    assert.equal(listA.every((row) => row.organizationId === ids.orgA), true);
    const templateA = await getDefaultTemplate(slugA);
    assert.ok(templateA);
    assert.equal(templateA.template.name, "Modelo da org A");
    assert.equal(templateA.template.organizationId, ids.orgA);
    await assert.rejects(async () => getContract(slugA, "not-a-uuid"), isNotFound);
    await assert.rejects(async () => listContractsForClient(slugA, "not-a-uuid"), isNotFound);
  });

  it("accepting a quote creates a draft with snapshot and rendered clauses", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const saved = await saveDefaultTemplate(slugA, templateFields());
    assert.equal(saved.ok, true);

    const { quoteId, contract } = await acceptNewQuote(slugA, ids.clientA1, { title: "Casamento Ana" });
    const quote = await getQuote(slugA, quoteId);
    const { contract: full, clauses } = await getContract(slugA, contract.id);

    assert.equal(full.organizationId, ids.orgA);
    assert.equal(full.clientId, ids.clientA1);
    assert.equal(full.quoteId, quoteId);
    assert.equal(full.status, "draft");
    assert.equal(full.archivedAt, null);
    assert.equal(full.title, "Casamento Ana");
    assert.equal(full.notes, "Observações do orçamento");
    assert.equal(full.eventDate, "2026-12-20");
    assert.equal(full.clientNameSnapshot, "Cliente A1");
    assert.equal(full.orgNameSnapshot, orgNameA);
    assert.equal(full.orgNameSnapshot, quote.quote.orgNameSnapshot);
    assert.equal(full.subtotalCents, quote.quote.subtotalCents);
    assert.equal(full.discountCents, quote.quote.discountCents);
    assert.equal(full.totalCents, quote.quote.totalCents);
    assert.equal(full.totalCents, 150_000);
    assert.equal(full.travelCents, quote.quote.travelCents);
    assert.equal(full.reservationCents, quote.quote.reservationCents);
    assert.equal(full.applyCashDiscount, quote.quote.applyCashDiscount);

    assert.equal(clauses.length, 2);
    assert.equal(clauses[0]!.title, "Partes");
    assert.equal(clauses[0]!.body, "Este contrato é firmado com Cliente A1.");
    assert.equal(clauses[1]!.title, "Valor e data");
    assert.equal(
      clauses[1]!.body,
      `O valor total é ${formatBRL(150_000)}, para o evento em 20/12/2026.`,
    );
    assert.equal(clauses[0]!.sortOrder, 0);
    assert.equal(clauses[1]!.sortOrder, 1);
    assert.equal(clauses[0]!.body.includes("{{"), false);
  });

  it("does not allow a second contract for the same quote unless the first is cancelled", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    await saveDefaultTemplate(slugA, templateFields());
    const { quoteId, contract } = await acceptNewQuote(slugA, ids.clientA1, { title: "Um contrato só" });

    const second = await createContractFromQuote(slugA, quoteId);
    assert.equal(second.ok, false);
    if (!second.ok) assert.equal(second.error, "Este orçamento já tem um contrato");
    const still = await getContractForQuote(slugA, quoteId);
    assert.ok(still);
    assert.equal(still.id, contract.id);

    const cancelled = await cancelContract(slugA, contract.id);
    assert.equal(cancelled.ok, true);
    const openAfterCancel = await getContractForQuote(slugA, quoteId);
    assert.equal(openAfterCancel, null);

    const recreated = await createContractFromQuote(slugA, quoteId);
    assert.equal(recreated.ok, true);
    if (!recreated.ok) return;
    assert.notEqual(recreated.id, contract.id);

    const open = await getContractForQuote(slugA, quoteId);
    assert.ok(open);
    assert.equal(open.id, recreated.id);
    assert.equal(open.status, "draft");
    assert.ok(open.number > contract.number, "new number is max+1, including cancelled");

    const cancelledRow = await getContract(slugA, contract.id);
    assert.equal(cancelledRow.contract.status, "cancelled");
    assert.ok(cancelledRow.contract.cancelledAt);

    const forClient = await listContractsForClient(slugA, ids.clientA1);
    assert.ok(forClient.some((row) => row.id === contract.id));
    assert.ok(forClient.some((row) => row.id === recreated.id));

    const openMap = await getOpenContractsByQuoteIds(slugA, [quoteId]);
    assert.equal(openMap[quoteId]?.id, recreated.id);
  });

  it("status only moves forward and only drafts are editable", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    await saveDefaultTemplate(slugA, templateFields());
    const { contract } = await acceptNewQuote(slugA, ids.clientA1, { title: "Fluxo de status" });

    const edited = await updateContractDraft(slugA, contract.id, draftFields());
    assert.equal(edited.ok, true);
    const afterEdit = await getContract(slugA, contract.id);
    assert.equal(afterEdit.contract.title, "Contrato editado");
    assert.equal(afterEdit.contract.notes, "Notas do rascunho");
    assert.equal(afterEdit.clauses.length, 1);
    assert.equal(afterEdit.clauses[0]!.title, "Cláusula editada");
    assert.equal(afterEdit.clauses[0]!.body, "Texto editado para {{cliente}}.");
    // Totals and dates stay on the snapshot and are not taken from the form.
    assert.equal(afterEdit.contract.totalCents, 150_000);
    assert.equal(afterEdit.contract.eventDate, "2026-12-20");

    const signedTooEarly = await markContractSigned(slugA, contract.id);
    assert.equal(signedTooEarly.ok, false);
    if (!signedTooEarly.ok) {
      assert.equal(signedTooEarly.error, "Só é possível marcar como assinado um contrato enviado");
    }

    const sent = await sendContract(slugA, contract.id);
    assert.equal(sent.ok, true);
    const afterSend = await getContract(slugA, contract.id);
    assert.equal(afterSend.contract.status, "sent");
    assert.ok(afterSend.contract.sentAt);

    const editSent = await updateContractDraft(slugA, contract.id, draftFields({ title: "hack" }));
    assert.equal(editSent.ok, false);
    if (!editSent.ok) assert.equal(editSent.error, "Só é possível editar um contrato em rascunho");
    const stillSent = await getContract(slugA, contract.id);
    assert.equal(stillSent.contract.title, "Contrato editado");

    const sendAgain = await sendContract(slugA, contract.id);
    assert.equal(sendAgain.ok, false);
    if (!sendAgain.ok) assert.equal(sendAgain.error, "Só é possível enviar um contrato em rascunho");

    const signed = await markContractSigned(slugA, contract.id);
    assert.equal(signed.ok, true);
    const afterSign = await getContract(slugA, contract.id);
    assert.equal(afterSign.contract.status, "signed");
    assert.ok(afterSign.contract.signedAt);
    assert.equal(afterSign.contract.signedBy, ids.ownerA);

    const editSigned = await updateContractDraft(slugA, contract.id, draftFields());
    assert.equal(editSigned.ok, false);
    const sendSigned = await sendContract(slugA, contract.id);
    assert.equal(sendSigned.ok, false);
    const signAgain = await markContractSigned(slugA, contract.id);
    assert.equal(signAgain.ok, false);
    if (!signAgain.ok) {
      assert.equal(signAgain.error, "Só é possível marcar como assinado um contrato enviado");
    }
    const cancelSigned = await cancelContract(slugA, contract.id);
    assert.equal(cancelSigned.ok, false);
    if (!cancelSigned.ok) {
      assert.equal(cancelSigned.error, "Só é possível cancelar um contrato em rascunho ou enviado");
    }
    const stillSigned = await getContract(slugA, contract.id);
    assert.equal(stillSigned.contract.status, "signed");

    const { contract: cancellable } = await acceptNewQuote(slugA, ids.clientA1, { title: "Para cancelar" });
    const cancelled = await cancelContract(slugA, cancellable.id);
    assert.equal(cancelled.ok, true);
    const editCancelled = await updateContractDraft(slugA, cancellable.id, draftFields());
    assert.equal(editCancelled.ok, false);
    const sendCancelled = await sendContract(slugA, cancellable.id);
    assert.equal(sendCancelled.ok, false);
    const signCancelled = await markContractSigned(slugA, cancellable.id);
    assert.equal(signCancelled.ok, false);
    const cancelAgain = await cancelContract(slugA, cancellable.id);
    assert.equal(cancelAgain.ok, false);
    if (!cancelAgain.ok) {
      assert.equal(cancelAgain.error, "Só é possível cancelar um contrato em rascunho ou enviado");
    }
  });

  it("archiveContract only allows draft or cancelled contracts", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    await saveDefaultTemplate(slugA, templateFields());

    const { contract: draft } = await acceptNewQuote(slugA, ids.clientA1, { title: "Arquivar rascunho" });
    const archivedDraft = await archiveContract(slugA, draft.id);
    assert.equal(archivedDraft.ok, true);
    const archivedRow = await getContract(slugA, draft.id);
    assert.ok(archivedRow.contract.archivedAt);
    const active = await listContracts(slugA, { archived: false });
    const archived = await listContracts(slugA, { archived: true });
    assert.equal(active.some((row) => row.id === draft.id), false);
    assert.ok(archived.some((row) => row.id === draft.id));

    const sendArchived = await sendContract(slugA, draft.id);
    assert.equal(sendArchived.ok, false);
    if (!sendArchived.ok) {
      assert.equal(sendArchived.error, "Não é possível alterar o status de um contrato arquivado");
    }

    await restoreContract(slugA, draft.id);
    const restored = await getContract(slugA, draft.id);
    assert.equal(restored.contract.archivedAt, null);
    assert.equal(restored.contract.status, "draft");

    const sent = await sendContract(slugA, draft.id);
    assert.equal(sent.ok, true);
    const archiveSent = await archiveContract(slugA, draft.id);
    assert.equal(archiveSent.ok, false);
    if (!archiveSent.ok) {
      assert.equal(archiveSent.error, "Só é possível arquivar um contrato em rascunho ou cancelado");
    }
    const signed = await markContractSigned(slugA, draft.id);
    assert.equal(signed.ok, true);
    const archiveSigned = await archiveContract(slugA, draft.id);
    assert.equal(archiveSigned.ok, false);
    if (!archiveSigned.ok) {
      assert.equal(archiveSigned.error, "Só é possível arquivar um contrato em rascunho ou cancelado");
    }

    const { contract: toCancel } = await acceptNewQuote(slugA, ids.clientA1, { title: "Arquivar cancelado" });
    assert.equal((await cancelContract(slugA, toCancel.id)).ok, true);
    const archiveCancelled = await archiveContract(slugA, toCancel.id);
    assert.equal(archiveCancelled.ok, true);
    const cancelledArchived = await getContract(slugA, toCancel.id);
    assert.ok(cancelledArchived.contract.archivedAt);
    assert.equal(cancelledArchived.contract.status, "cancelled");
  });

  it("contract numbers increment per org without cross-org collision", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    await saveDefaultTemplate(slugA, templateFields({ name: "Modelo A números" }));

    async function allContracts(slug: string) {
      const live = await listContracts(slug, { archived: false });
      const archived = await listContracts(slug, { archived: true });
      return [...live, ...archived];
    }

    const beforeA = await allContracts(slugA);
    const maxA = beforeA.reduce((max, row) => Math.max(max, row.number), 0);

    const first = await acceptNewQuote(slugA, ids.clientA1, { title: "Número A1" });
    const second = await acceptNewQuote(slugA, ids.clientA2, { title: "Número A2" });
    assert.equal(first.contract.number, maxA + 1);
    assert.equal(second.contract.number, maxA + 2);
    assert.equal(first.contract.organizationId, ids.orgA);
    assert.equal(second.contract.organizationId, ids.orgA);

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    await saveDefaultTemplate(slugB, templateFields({ name: "Modelo B números" }));
    const beforeB = await allContracts(slugB);
    const maxB = beforeB.reduce((max, row) => Math.max(max, row.number), 0);
    const firstB = await acceptNewQuote(slugB, ids.clientB, { title: "Número B1" });
    assert.equal(firstB.contract.number, maxB + 1);
    assert.equal(firstB.contract.organizationId, ids.orgB);

    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const listA = await allContracts(slugA);
    assert.equal(listA.every((row) => row.organizationId === ids.orgA), true);
    assert.equal(listA.some((row) => row.id === firstB.contract.id), false);
    const numbersA = listA.map((row) => row.number);
    assert.equal(new Set(numbersA).size, numbersA.length, "numbers are unique inside org A");
    assert.ok(listA.some((row) => row.id === first.contract.id && row.number === first.contract.number));
    assert.ok(listA.some((row) => row.id === second.contract.id && row.number === second.contract.number));

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    const listB = await allContracts(slugB);
    assert.equal(listB.every((row) => row.organizationId === ids.orgB), true);
    assert.equal(listB.some((row) => row.id === first.contract.id || row.id === second.contract.id), false);
    // Same number may exist in both orgs (no cross-org unique constraint).
    if (first.contract.number === firstB.contract.number) {
      assert.notEqual(first.contract.id, firstB.contract.id);
    }
  });
});
