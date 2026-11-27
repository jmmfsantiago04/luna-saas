import { config } from "dotenv";
import { and, eq, isNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { Pool } from "pg";
import { parseClientFields } from "@/lib/clients/validation";
import { parseLookupFields } from "@/lib/clients/lookup-validation";
import { hashPassword, passwordSchema } from "@/lib/password";
import {
  clientCategories,
  clients,
  clientSources,
  loginAttempts,
  organizationCommercialSettings,
  organizationMembers,
  organizations,
  services,
  users,
} from "@/db/schema";

/** Neon dev branch endpoint. Seed recusa qualquer outro host. */
export const DEV_ENDPOINT = "ep-fancy-snow-b6qtmlsp";

export const DEV_TEST_USER_EMAIL = "teste@luna.dev";
export const DEV_TEST_USER_NAME = "Teste Luna";
/** Fora do repositório: email e senha da conta de teste. */
export const DEV_LOGIN_FILE = "C:\\Users\\jmmfs\\luna-teste-login.txt";

const LUNA_NOTES = "Saldo parcelável via Pix ou transferência até a data do evento.";

export const LUNA_COMMERCIAL_SETTINGS = {
  reservationPercent: 30,
  cashDiscountPercent: 5,
  storiesDeliveryDays: 1,
  galleryDeliveryDays: 7,
  alignmentDaysBefore: 15,
  notes: LUNA_NOTES,
} as const;

export const LUNA_SERVICES = [
  { name: "MADELEINE", durationHours: 6, priceCents: 150_000, sortOrder: 1 },
  { name: "ÉLOISE", durationHours: 8, priceCents: 195_000, sortOrder: 2 },
  { name: "BLANCHE", durationHours: 10, priceCents: 250_000, sortOrder: 3 },
] as const;

const EXTRA_HOUR_CENTS = 30_000;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SLUG_MAX = 40;

export type SeedDatabase = ReturnType<typeof drizzle>;

export type SeedLunaResult = {
  slug: string;
  orgCreated: boolean;
  ownerHandle: string | null;
  userCreated: boolean;
  userEmail: string | null;
  loginFileWritten: boolean;
  servicesInserted: string[];
  servicesSkipped: string[];
  settings: "inserted" | "unchanged" | "left-existing";
  sourcesInserted: string[];
  categoriesInserted: string[];
  clientsInserted: string[];
  clientsSkipped: string[];
};

function emailHandle(email: string) {
  const at = email.indexOf("@");
  return (at === -1 ? email : email.slice(0, at)).trim() || "desconhecido";
}

function hostOf(url: string): string {
  const normalized = url.replace(/^postgres(ql)?:/i, "https:");
  return new URL(normalized).host;
}

/** Aborta se a URL não apontar para o endpoint dev. Nunca registra a URL. */
export function assertDevDatabaseUrl(url: string | undefined, label: string) {
  if (!url) {
    throw new Error(`${label} ausente. Abortando o seed.`);
  }
  let host: string;
  try {
    host = hostOf(url);
  } catch {
    throw new Error(`${label} inválida. Abortando o seed.`);
  }
  if (!host.includes(DEV_ENDPOINT)) {
    throw new Error(
      `${label} não aponta para o Neon dev (${DEV_ENDPOINT}). Abortando o seed.`,
    );
  }
}

export function assertDevEnvironment() {
  const branch = process.env.NEON_BRANCH?.trim();
  if (branch && branch !== "dev") {
    throw new Error(`NEON_BRANCH=${branch} não é dev. Abortando o seed.`);
  }
  const unpooled = process.env.DATABASE_URL_UNPOOLED;
  const pooled = process.env.DATABASE_URL;
  if (unpooled) assertDevDatabaseUrl(unpooled, "DATABASE_URL_UNPOOLED");
  if (pooled) assertDevDatabaseUrl(pooled, "DATABASE_URL");
  if (!unpooled && !pooled) {
    throw new Error("DATABASE_URL ausente. Abortando o seed.");
  }
}

function isUniqueViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && "code" in err && (err as { code: string }).code === "23505";
}

async function pickOwner(db: SeedDatabase) {
  const all = await db
    .select({ id: users.id, email: users.email, createdAt: users.createdAt })
    .from(users);

  if (all.length === 0) {
    throw new Error("Nenhum usuário no banco dev. Crie uma conta antes de semear a organização.");
  }
  if (all.length === 1) {
    return { user: all[0]!, reason: "único usuário do dev" };
  }

  const owners = await db
    .select({
      id: users.id,
      email: users.email,
      createdAt: users.createdAt,
    })
    .from(organizationMembers)
    .innerJoin(users, eq(users.id, organizationMembers.userId))
    .where(eq(organizationMembers.role, "owner"));

  const uniqueOwners = new Map(owners.map((row) => [row.id, row]));
  const candidates = uniqueOwners.size > 0 ? [...uniqueOwners.values()] : all;
  const candidateEmails = new Set(candidates.map((row) => row.email.toLowerCase()));

  const recentLogins = await db
    .select({
      email: loginAttempts.email,
      lastAt: sql<Date | null>`max(${loginAttempts.createdAt})`.as("last_at"),
    })
    .from(loginAttempts)
    .where(eq(loginAttempts.success, true))
    .groupBy(loginAttempts.email);

  const latestLogin = recentLogins
    .filter((row) => candidateEmails.has(row.email.toLowerCase()) && row.lastAt)
    .sort((a, b) => new Date(b.lastAt!).getTime() - new Date(a.lastAt!).getTime())[0];

  if (latestLogin) {
    const match = candidates.find(
      (row) => row.email.toLowerCase() === latestLogin.email.toLowerCase(),
    );
    if (match) {
      return {
        user: match,
        reason: uniqueOwners.size > 0 ? "owner com login mais recente" : "login mais recente",
      };
    }
  }

  const newest = [...candidates].sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
  )[0]!;
  return {
    user: newest,
    reason: uniqueOwners.size > 0 ? "owner mais recente" : "usuário mais recente",
  };
}

export async function ensureDevOrg(
  db: SeedDatabase,
  slug: string,
  name: string,
): Promise<{ orgId: string; created: boolean; ownerHandle: string | null; ownerReason: string | null }> {
  const [existing] = await db
    .select({ id: organizations.id })
    .from(organizations)
    .where(eq(organizations.slug, slug))
    .limit(1);

  if (existing) {
    return { orgId: existing.id, created: false, ownerHandle: null, ownerReason: null };
  }

  const { user, reason } = await pickOwner(db);
  try {
    const org = await db.transaction(async (tx) => {
      const [createdOrg] = await tx
        .insert(organizations)
        .values({ name, slug })
        .returning({ id: organizations.id });
      if (!createdOrg) throw new Error("Não foi possível criar a organização.");
      await tx.insert(organizationMembers).values({
        organizationId: createdOrg.id,
        userId: user.id,
        role: "owner",
      });
      return createdOrg;
    });
    return {
      orgId: org.id,
      created: true,
      ownerHandle: emailHandle(user.email),
      ownerReason: reason,
    };
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    const [race] = await db
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.slug, slug))
      .limit(1);
    if (!race) throw err;
    return { orgId: race.id, created: false, ownerHandle: null, ownerReason: null };
  }
}

function settingsMatch(
  row: {
    reservationPercent: number | null;
    cashDiscountPercent: number | null;
    storiesDeliveryDays: number | null;
    galleryDeliveryDays: number | null;
    alignmentDaysBefore: number | null;
    notes: string | null;
  },
) {
  return (
    row.reservationPercent === LUNA_COMMERCIAL_SETTINGS.reservationPercent &&
    row.cashDiscountPercent === LUNA_COMMERCIAL_SETTINGS.cashDiscountPercent &&
    row.storiesDeliveryDays === LUNA_COMMERCIAL_SETTINGS.storiesDeliveryDays &&
    row.galleryDeliveryDays === LUNA_COMMERCIAL_SETTINGS.galleryDeliveryDays &&
    row.alignmentDaysBefore === LUNA_COMMERCIAL_SETTINGS.alignmentDaysBefore &&
    row.notes === LUNA_COMMERCIAL_SETTINGS.notes
  );
}

export async function seedLunaBahia(
  db: SeedDatabase,
  orgId: string,
): Promise<Pick<SeedLunaResult, "servicesInserted" | "servicesSkipped" | "settings">> {
  const servicesInserted: string[] = [];
  const servicesSkipped: string[] = [];
  const now = new Date();

  for (const item of LUNA_SERVICES) {
    const [dup] = await db
      .select({ id: services.id })
      .from(services)
      .where(and(eq(services.organizationId, orgId), sql`lower(${services.name}) = lower(${item.name})`))
      .limit(1);

    if (dup) {
      servicesSkipped.push(item.name);
      continue;
    }

    try {
      await db.insert(services).values({
        organizationId: orgId,
        name: item.name,
        durationMinutes: item.durationHours * 60,
        priceCents: item.priceCents,
        extraHourPriceCents: EXTRA_HOUR_CENTS,
        plusTravel: true,
        deliverables: [],
        sortOrder: item.sortOrder,
        createdAt: now,
        updatedAt: now,
        archivedAt: null,
      });
      servicesInserted.push(item.name);
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      servicesSkipped.push(item.name);
    }
  }

  const [existingSettings] = await db
    .select()
    .from(organizationCommercialSettings)
    .where(eq(organizationCommercialSettings.organizationId, orgId))
    .limit(1);

  let settings: SeedLunaResult["settings"];
  if (!existingSettings) {
    await db.insert(organizationCommercialSettings).values({
      organizationId: orgId,
      ...LUNA_COMMERCIAL_SETTINGS,
      updatedAt: now,
    });
    settings = "inserted";
  } else if (settingsMatch(existingSettings)) {
    settings = "unchanged";
  } else {
    settings = "left-existing";
  }

  return { servicesInserted, servicesSkipped, settings };
}


function generateDevPassword(email: string): string {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const extra = "!@#$%_-";
  const all = letters + digits + extra;
  const pick = (set: string) => set[randomBytes(1)[0]! % set.length]!;

  for (let attempt = 0; attempt < 20; attempt++) {
    const chars = [pick(letters), pick(letters), pick(digits), pick(extra)];
    while (chars.length < 20) chars.push(pick(all));
    for (let i = chars.length - 1; i > 0; i--) {
      const j = randomBytes(1)[0]! % (i + 1);
      [chars[i], chars[j]] = [chars[j]!, chars[i]!];
    }
    const password = chars.join("");
    if (passwordSchema(email).safeParse(password).success) return password;
  }
  throw new Error("Não foi possível gerar uma senha válida para o usuário de teste.");
}

function writeLoginFile(email: string, password: string) {
  const body =
    "# Conta de teste do luna-saas (Neon dev). Nao compartilhe.\n" +
    `email=${email}\n` +
    `password=${password}\n`;
  writeFileSync(DEV_LOGIN_FILE, body, { encoding: "utf8", flag: "w" });
}

export async function ensureDevUser(
  db: SeedDatabase,
  email = DEV_TEST_USER_EMAIL,
  name = DEV_TEST_USER_NAME,
): Promise<{ created: boolean; email: string; loginFileWritten: boolean }> {
  const normalized = email.trim().toLowerCase();
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, normalized))
    .limit(1);

  if (existing) {
    return { created: false, email: normalized, loginFileWritten: false };
  }

  const password = generateDevPassword(normalized);
  const passwordHash = await hashPassword(password);

  try {
    await db.insert(users).values({
      name,
      email: normalized,
      passwordHash,
    });
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    return { created: false, email: normalized, loginFileWritten: false };
  }

  writeLoginFile(normalized, password);
  return { created: true, email: normalized, loginFileWritten: true };
}


const DEFAULT_TEST_SOURCES = ["Instagram", "Indicação"] as const;
const DEFAULT_TEST_CATEGORIES = ["Casamento", "Ensaio"] as const;

export const LUNA_TEST_CLIENTS = [
  {
    name: "Ana Souza",
    type: "person" as const,
    email: "ana.souza@exemplo.com",
    phone: "(71) 98888-1001",
    notes: "Cliente fictício de teste.",
    tags: "teste, noiva",
  },
  {
    name: "Bruno Lima",
    type: "person" as const,
    email: "bruno.lima@exemplo.com",
    phone: "(71) 98888-1002",
    notes: "Cliente fictício de teste.",
    tags: "teste",
  },
  {
    name: "Carla Mendes",
    type: "person" as const,
    email: "carla.mendes@exemplo.com",
    phone: "(11) 97777-2003",
    notes: "Cliente fictício de teste.",
    tags: "teste, ensaio",
  },
  {
    name: "Estúdio Norte Ltda",
    type: "company" as const,
    email: "contato@estudio-norte.exemplo.com",
    phone: "(21) 3333-4004",
    contact: "Paulo Norte",
    notes: "Empresa fictícia de teste.",
    tags: "teste, corporativo",
  },
  {
    name: "Diego Martins",
    type: "person" as const,
    email: "diego.martins@exemplo.com",
    phone: "(71) 91234-5566",
    notes: "Cliente fictício de teste.",
    tags: "teste",
  },
  {
    name: "Fernanda Alves",
    type: "person" as const,
    email: "fernanda.alves@exemplo.com",
    phone: "(71) 99876-4321",
    notes: "Cliente fictício de teste.",
    tags: "teste, noiva",
  },
  {
    name: "Instituto Horizonte",
    type: "company" as const,
    email: "ola@horizonte.exemplo.com",
    phone: "(71) 3222-7788",
    contact: "Marina Horizonte",
    notes: "Empresa fictícia de teste.",
    tags: "teste, evento",
  },
] as const;

async function listActiveLookups(
  db: SeedDatabase,
  table: typeof clientSources | typeof clientCategories,
  orgId: string,
) {
  return db
    .select({ id: table.id, name: table.name })
    .from(table)
    .where(and(eq(table.organizationId, orgId), isNull(table.archivedAt)));
}

async function ensureLookups(
  db: SeedDatabase,
  table: typeof clientSources | typeof clientCategories,
  orgId: string,
  defaults: readonly string[],
): Promise<{ rows: { id: string; name: string }[]; inserted: string[] }> {
  const inserted: string[] = [];
  let rows = await listActiveLookups(db, table, orgId);
  if (rows.length === 0) {
    for (const name of defaults) {
      const parsed = parseLookupFields({ name });
      if (!parsed.success) {
        throw new Error(`Nome de lista inválido: ${name}`);
      }
      try {
        await db.insert(table).values({
          organizationId: orgId,
          name: parsed.data.name,
        });
        inserted.push(parsed.data.name);
      } catch (err) {
        if (!isUniqueViolation(err)) throw err;
      }
    }
    rows = await listActiveLookups(db, table, orgId);
  }
  return { rows, inserted };
}

export async function seedDevClients(db: SeedDatabase, orgId: string) {
  const sources = await ensureLookups(db, clientSources, orgId, DEFAULT_TEST_SOURCES);
  const categories = await ensureLookups(db, clientCategories, orgId, DEFAULT_TEST_CATEGORIES);
  const clientsInserted: string[] = [];
  const clientsSkipped: string[] = [];
  const now = new Date();

  for (const [index, item] of LUNA_TEST_CLIENTS.entries()) {
    const [dup] = await db
      .select({ id: clients.id })
      .from(clients)
      .where(and(eq(clients.organizationId, orgId), sql`lower(${clients.name}) = lower(${item.name})`))
      .limit(1);
    if (dup) {
      clientsSkipped.push(item.name);
      continue;
    }

    const sourceId = sources.rows[index % Math.max(sources.rows.length, 1)]?.id ?? "";
    const categoryId = categories.rows[index % Math.max(categories.rows.length, 1)]?.id ?? "";
    const parsed = parseClientFields({
      name: item.name,
      type: item.type,
      email: item.email,
      phone: item.phone,
      contact: "contact" in item ? item.contact : "",
      notes: item.notes,
      tags: item.tags,
      sourceId,
      categoryId,
    });
    if (!parsed.success) {
      throw new Error(`Cliente de teste inválido: ${item.name}`);
    }

    try {
      await db.insert(clients).values({
        ...parsed.data,
        organizationId: orgId,
        createdAt: now,
        updatedAt: now,
        archivedAt: null,
      });
      clientsInserted.push(item.name);
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      clientsSkipped.push(item.name);
    }
  }

  return {
    sourcesInserted: sources.inserted,
    categoriesInserted: categories.inserted,
    clientsInserted,
    clientsSkipped,
  };
}

function parseArgs(argv: string[]) {
  const args = argv.slice(2);
  let slug: string | undefined;
  let ensureOrg = false;
  let ensureUser = false;
  let withClients = false;
  let orgName: string | undefined;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg === "--ensure-org") {
      ensureOrg = true;
      continue;
    }
    if (arg === "--ensure-user") {
      ensureUser = true;
      continue;
    }
    if (arg === "--with-clients") {
      withClients = true;
      continue;
    }
    if (arg === "--org-name") {
      orgName = args[++i];
      continue;
    }
    if (arg.startsWith("--")) {
      throw new Error(`Flag desconhecida: ${arg}`);
    }
    if (slug) throw new Error("Informe um único slug.");
    slug = arg;
  }

  return { slug, ensureOrg, ensureUser, withClients, orgName };
}

function defaultOrgName(slug: string, orgName?: string) {
  if (orgName && orgName.trim()) return orgName.trim();
  if (slug === "luna-teste") return "Luna Teste";
  return slug
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export async function runSeedLunaCli(argv = process.argv): Promise<SeedLunaResult> {
  config({ path: ".env.local" });
  const { slug, ensureOrg, ensureUser, withClients, orgName } = parseArgs(argv);
  if (!slug) {
    throw new Error("Uso: npm run db:seed-luna -- <slug> [--ensure-org] [--ensure-user] [--with-clients] [--org-name \"Luna Teste\"]");
  }
  if (!SLUG_RE.test(slug) || slug.length > SLUG_MAX) {
    throw new Error(`Slug inválido: use apenas a-z, 0-9 e hífens, até ${SLUG_MAX} caracteres.`);
  }

  assertDevEnvironment();
  const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  assertDevDatabaseUrl(url, "DATABASE_URL_UNPOOLED");

  const pool = new Pool({ connectionString: url });
  const db = drizzle({ client: pool, schema: { users, organizations, organizationMembers, loginAttempts, services, organizationCommercialSettings, clientSources, clientCategories, clients } });

  try {
    let userCreated = false;
    let userEmail: string | null = null;
    let loginFileWritten = false;
    if (ensureUser) {
      const user = await ensureDevUser(db);
      userCreated = user.created;
      userEmail = user.email;
      loginFileWritten = user.loginFileWritten;
      if (user.created) {
        console.log(`Usuário de teste criado: ${user.email}. Senha gravada em ${DEV_LOGIN_FILE}`);
      } else {
        console.log(`Usuário de teste já existia: ${user.email}. Senha não foi alterada.`);
      }
    }

    const [org] = await db
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.slug, slug))
      .limit(1);

    let orgId: string;
    let orgCreated = false;
    let ownerHandle: string | null = null;
    let ownerReason: string | null = null;

    if (org) {
      orgId = org.id;
    } else if (ensureOrg) {
      const created = await ensureDevOrg(db, slug, defaultOrgName(slug, orgName));
      orgId = created.orgId;
      orgCreated = created.created;
      ownerHandle = created.ownerHandle;
      ownerReason = created.ownerReason;
    } else {
      throw new Error(
        `Organização "${slug}" não existe. Recrie com --ensure-org (somente no dev).`,
      );
    }

    const seeded = await seedLunaBahia(db, orgId);
    const emptyClients = {
      sourcesInserted: [] as string[],
      categoriesInserted: [] as string[],
      clientsInserted: [] as string[],
      clientsSkipped: [] as string[],
    };
    const clientSeed = withClients ? await seedDevClients(db, orgId) : emptyClients;
    const result: SeedLunaResult = {
      slug,
      orgCreated,
      ownerHandle,
      userCreated,
      userEmail,
      loginFileWritten,
      servicesInserted: seeded.servicesInserted,
      servicesSkipped: seeded.servicesSkipped,
      settings: seeded.settings,
      sourcesInserted: clientSeed.sourcesInserted,
      categoriesInserted: clientSeed.categoriesInserted,
      clientsInserted: clientSeed.clientsInserted,
      clientsSkipped: clientSeed.clientsSkipped,
    };

    console.log(`Seed Luna Bahia em /${slug}`);
    if (orgCreated) {
      console.log(`Organização criada. Owner (handle): ${ownerHandle} (${ownerReason})`);
    } else {
      console.log("Organização já existia; associação de membros não foi alterada.");
    }
    if (seeded.servicesInserted.length) {
      console.log("Serviços inseridos: " + seeded.servicesInserted.join(", "));
    }
    if (seeded.servicesSkipped.length) {
      console.log("Serviços já existiam (pulados): " + seeded.servicesSkipped.join(", "));
    }
    if (seeded.settings === "inserted") console.log("Condições comerciais inseridas.");
    else if (seeded.settings === "unchanged") console.log("Condições comerciais já estavam iguais; nada a fazer.");
    else console.log("Condições comerciais já existiam com outros valores; deixadas como estão.");
    if (withClients) {
      if (clientSeed.sourcesInserted.length) {
        console.log("Origens criadas: " + clientSeed.sourcesInserted.join(", "));
      }
      if (clientSeed.categoriesInserted.length) {
        console.log("Categorias criadas: " + clientSeed.categoriesInserted.join(", "));
      }
      if (clientSeed.clientsInserted.length) {
        console.log("Clientes inseridos: " + clientSeed.clientsInserted.join(", "));
      }
      if (clientSeed.clientsSkipped.length) {
        console.log("Clientes já existiam (pulados): " + clientSeed.clientsSkipped.join(", "));
      }
    }

    return result;
  } finally {
    await pool.end();
  }
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1]);

if (isMain) {
  runSeedLunaCli().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : "Falha no seed";
    console.error(message);
    process.exit(1);
  });
}
