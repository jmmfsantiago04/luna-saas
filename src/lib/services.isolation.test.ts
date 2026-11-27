/**
 * Integration: services + commercial settings data layer against Neon DEV.
 * Real create/list/get/update/archive/restore + requireOrg; auth mocked.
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

function serviceFields(overrides: Record<string, string> = {}) {
  return {
    name: "Pacote Alfa",
    description: "Cobertura de 6h",
    durationHours: "6",
    price: "1.500,00",
    extraHourPrice: "300",
    plusTravel: "on",
    deliverables: "Stories no dia seguinte\nGaleria em 7 dias",
    ...overrides,
  };
}

function serviceFormData(overrides: Record<string, string> = {}) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(serviceFields(overrides))) {
    formData.set(key, value);
  }
  return formData;
}

function settingsFormData(overrides: Record<string, string> = {}) {
  const formData = new FormData();
  const values = {
    reservationPercent: "30",
    cashDiscountPercent: "5",
    storiesDeliveryDays: "1",
    galleryDeliveryDays: "7",
    alignmentDaysBefore: "15",
    notes: "Notas da org A",
    ...overrides,
  };
  for (const [key, value] of Object.entries(values)) formData.set(key, value);
  return formData;
}

describe("services data layer (integration, neon dev)", { concurrency: false }, async () => {
  const runId = `${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`;
  const prefix = `svc-${runId}`;
  const emailA = `${prefix}-owner-a@luna-svc.test`;
  const emailB = `${prefix}-owner-b@luna-svc.test`;
  const slugA = `${prefix}-orga`;
  const slugB = `${prefix}-orgb`;

  const ids = {
    ownerA: "" as string,
    ownerB: "" as string,
    orgA: "" as string,
    orgB: "" as string,
    serviceA: "" as string,
    serviceB: "" as string,
  };

  const { db } = await import("@/db");
  const schema = await import("@/db/schema");
  const { eq, or, like, inArray } = await import("drizzle-orm");
  const { listServices, getService, createService, updateService, archiveService, restoreService } =
    await import("@/lib/services");
  const { getCommercialSettings, upsertCommercialSettings } = await import("@/lib/services/settings");
  const { createServiceAction, upsertCommercialSettingsAction } = await import(
    "@/app/app/[org]/services/actions"
  );

  const { users, organizations, organizationMembers, services, organizationCommercialSettings } = schema;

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
      await db
        .delete(organizationCommercialSettings)
        .where(inArray(organizationCommercialSettings.organizationId, orgIds));
      await db.delete(services).where(inArray(services.organizationId, orgIds));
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
        { email: emailA, name: "Svc Owner A", sessionVersion: 0 },
        { email: emailB, name: "Svc Owner B", sessionVersion: 0 },
      ])
      .returning({ id: users.id, email: users.email });
    const byEmail = Object.fromEntries(inserted.map((u) => [u.email, u.id]));
    ids.ownerA = byEmail[emailA]!;
    ids.ownerB = byEmail[emailB]!;

    const [orgA] = await db
      .insert(organizations)
      .values({ name: `Svc Org A ${runId}`, slug: slugA })
      .returning({ id: organizations.id });
    const [orgB] = await db
      .insert(organizations)
      .values({ name: `Svc Org B ${runId}`, slug: slugB })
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

  it("createService and listServices stay in the session org", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });

    const bad = await createService(slugA, serviceFields({ name: "  " }));
    assert.equal(bad.ok, false);
    if (!bad.ok) assert.ok(bad.fieldErrors?.name);

    const created = await createService(slugA, serviceFields());
    assert.equal(created.ok, true);
    if (!created.ok) return;
    ids.serviceA = created.id;

    const row = await getService(slugA, ids.serviceA);
    assert.equal(row.organizationId, ids.orgA);
    assert.equal(row.name, "Pacote Alfa");
    assert.equal(row.durationMinutes, 360);
    assert.equal(row.priceCents, 150_000);
    assert.equal(row.extraHourPriceCents, 30_000);
    assert.equal(row.plusTravel, true);
    assert.deepEqual(row.deliverables, ["Stories no dia seguinte", "Galeria em 7 dias"]);
    assert.equal(row.archivedAt, null);

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    const createdB = await createService(slugB, serviceFields({ name: "Pacote Beta", price: "2.500,00" }));
    assert.equal(createdB.ok, true);
    if (!createdB.ok) return;
    ids.serviceB = createdB.id;

    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const listed = await listServices(slugA, { status: "active" });
    assert.ok(listed.some((s) => s.id === ids.serviceA));
    assert.equal(listed.some((s) => s.id === ids.serviceB), false);
    assert.equal(listed.every((s) => s.organizationId === ids.orgA), true);
    assert.equal(listed.every((s) => s.archivedAt === null), true);
  });

  it("cross-org get/update/archive are denied (notFound)", async () => {
    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });

    await assert.rejects(async () => listServices(slugA), isNotFound);
    await assert.rejects(async () => getService(slugA, ids.serviceA), isNotFound);
    await assert.rejects(
      async () => updateService(slugA, ids.serviceA, serviceFields({ name: "hack" })),
      isNotFound,
    );
    await assert.rejects(async () => archiveService(slugA, ids.serviceA), isNotFound);
    await assert.rejects(async () => restoreService(slugA, ids.serviceA), isNotFound);

    await assert.rejects(async () => getService(slugB, ids.serviceA), isNotFound);
    await assert.rejects(
      async () => updateService(slugB, ids.serviceA, serviceFields({ name: "hack" })),
      isNotFound,
    );
    await assert.rejects(async () => archiveService(slugB, ids.serviceA), isNotFound);
    await assert.rejects(async () => restoreService(slugB, ids.serviceA), isNotFound);

    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const listA = await listServices(slugA, { status: "active" });
    assert.equal(listA.some((s) => s.id === ids.serviceB), false);
    await assert.rejects(async () => getService(slugA, "not-a-uuid"), isNotFound);
  });

  it("rejects a case-insensitive duplicate service name in the same org", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const dup = await createService(slugA, serviceFields({ name: "pacote alfa" }));
    assert.equal(dup.ok, false);
    if (!dup.ok) {
      assert.equal(dup.error, "Já existe um serviço com esse nome");
      assert.deepEqual(dup.fieldErrors?.name, ["Já existe um serviço com esse nome"]);
    }

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    const otherOrg = await createService(slugB, serviceFields({ name: "Pacote Alfa" }));
    assert.equal(otherOrg.ok, true);
  });

  it("createServiceAction ignores organizationId in FormData and stamps the session org", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const name = "Pacote da Action";

    const invalid = await createServiceAction(slugA, {}, serviceFormData({ name: "   " }));
    assert.equal(invalid.error, "Dados inválidos");
    assert.ok(invalid.fieldErrors?.name);

    await assert.rejects(
      async () =>
        createServiceAction(slugA, {}, serviceFormData({ name, organizationId: ids.orgB })),
      (err) => isRedirect(err, `/app/${slugA}/services`),
    );

    const [row] = await db
      .select()
      .from(services)
      .where(eq(services.name, name))
      .limit(1);
    assert.ok(row);
    assert.equal(row.organizationId, ids.orgA);
    assert.notEqual(row.organizationId, ids.orgB);

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    await assert.rejects(
      async () => createServiceAction(slugA, {}, serviceFormData({ name: "Pacote B na org A" })),
      isNotFound,
    );
  });

  it("commercial settings are isolated per org", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    assert.equal(await getCommercialSettings(slugA), null);

    const saved = await upsertCommercialSettings(slugA, {
      reservationPercent: "30",
      cashDiscountPercent: "5",
      storiesDeliveryDays: "1",
      galleryDeliveryDays: "7",
      alignmentDaysBefore: "15",
      notes: "Notas da org A",
    });
    assert.equal(saved.ok, true);
    const settingsA = await getCommercialSettings(slugA);
    assert.ok(settingsA);
    assert.equal(settingsA.organizationId, ids.orgA);
    assert.equal(settingsA.reservationPercent, 30);
    assert.equal(settingsA.notes, "Notas da org A");

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    assert.equal(await getCommercialSettings(slugB), null);
    await assert.rejects(async () => getCommercialSettings(slugA), isNotFound);
    await assert.rejects(
      async () => upsertCommercialSettings(slugA, { reservationPercent: "99" }),
      isNotFound,
    );

    const savedB = await upsertCommercialSettingsAction(
      slugB,
      {},
      settingsFormData({
        reservationPercent: "10",
        notes: "Notas da org B",
        organizationId: ids.orgA,
      }),
    );
    assert.equal(savedB.ok, true);

    const settingsB = await getCommercialSettings(slugB);
    assert.ok(settingsB);
    assert.equal(settingsB.organizationId, ids.orgB);
    assert.equal(settingsB.reservationPercent, 10);
    assert.equal(settingsB.notes, "Notas da org B");

    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const stillA = await getCommercialSettings(slugA);
    assert.ok(stillA);
    assert.equal(stillA.reservationPercent, 30);
    assert.equal(stillA.notes, "Notas da org A");
  });

  it("archiveService and restoreService only affect the session org list", async () => {
    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const archived = await archiveService(slugA, ids.serviceA);
    assert.equal(archived.id, ids.serviceA);

    const active = await listServices(slugA, { status: "active" });
    assert.equal(active.some((s) => s.id === ids.serviceA), false);

    const hidden = await listServices(slugA, { status: "archived" });
    const row = hidden.find((s) => s.id === ids.serviceA);
    assert.ok(row);
    assert.ok(row.archivedAt);

    const restored = await restoreService(slugA, ids.serviceA);
    assert.equal(restored.id, ids.serviceA);
    const after = await getService(slugA, ids.serviceA);
    assert.equal(after.archivedAt, null);
    const activeAgain = await listServices(slugA, { status: "active" });
    assert.ok(activeAgain.some((s) => s.id === ids.serviceA));

    sessionBox.current = asSession({ id: ids.ownerB, email: emailB });
    await assert.rejects(async () => archiveService(slugB, ids.serviceA), isNotFound);

    sessionBox.current = asSession({ id: ids.ownerA, email: emailA });
    const check = await getService(slugA, ids.serviceA);
    assert.equal(check.archivedAt, null);
  });
});
