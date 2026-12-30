/**
 * SHARED-capable bank-core: kit Prisma extension + request ALS, two orgs on Postgres.
 */
import { GlAccountType, Prisma, PrismaClient } from "@era/bank-core-database";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import {
  asSatellitePrisma,
  createSatelliteTenantExtension,
} from "@era/satellite-kit/tenancy";
import { runInSatelliteTenant } from "../../../../packages/satellite-kit/src/tenancy/satellite-tenant-context";

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function resolveIntegrationDatabaseUrl(): string | null {
  const direct = process.env.BANK_CORE_INTEGRATION_DATABASE_URL?.trim();
  if (direct) return direct;
  const base = process.env.DATABASE_URL?.trim();
  if (!base) return null;
  try {
    const url = new URL(base);
    url.pathname = "/era_bank_core_isolated_ci";
    return url.toString();
  } catch {
    return null;
  }
}

const integrationDbUrl = resolveIntegrationDatabaseUrl();
const describePg = integrationDbUrl ? describe : describe.skip;

describePg("era-bank-core SHARED tenant (Postgres)", () => {
  let prisma: ReturnType<typeof asSatellitePrisma<PrismaClient>>;
  let pool: Pool;
  const prevDb = process.env.DATABASE_URL;

  beforeAll(async () => {
    if (!integrationDbUrl) return;
    process.env.DATABASE_URL = integrationDbUrl;
    pool = new Pool({ connectionString: integrationDbUrl });
    const adapter = new PrismaPg(pool as unknown as never);
    const base = new PrismaClient({ adapter });
    prisma = asSatellitePrisma(
      base.$extends(
        createSatelliteTenantExtension(Prisma as never) as never,
      ) as unknown as PrismaClient,
    );
    await prisma.$connect();

    for (const [org, suffix] of [
      [ORG_A, "a"],
      [ORG_B, "b"],
    ] as const) {
      await runInSatelliteTenant(org, async () => {
        await prisma.bankInstitutionConfig.upsert({
          where: { bankOrgId: org },
          create: {
            organizationId: org,
            bankOrgId: org,
          },
          update: {},
        });
        await prisma.glAccount.upsert({
          where: {
            bankOrgId_code: { bankOrgId: org, code: `ISO-${suffix}` },
          },
          create: {
            organizationId: org,
            bankOrgId: org,
            code: `ISO-${suffix}`,
            name: `Isolation ${suffix}`,
            type: GlAccountType.ASSET,
          },
          update: {},
        });
      });
    }
  }, 120_000);

  afterAll(async () => {
    if (prisma) await prisma.$disconnect();
    if (pool) await pool.end();
    if (prevDb === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDb;
  });

  it("parallel org contexts see only their GL rows", async () => {
    const rowsA = await runInSatelliteTenant(ORG_A, async () =>
      prisma.glAccount.findMany({ where: { code: { startsWith: "ISO-" } } }),
    );
    const rowsB = await runInSatelliteTenant(ORG_B, async () =>
      prisma.glAccount.findMany({ where: { code: { startsWith: "ISO-" } } }),
    );
    expect(rowsA.map((r) => r.code).sort()).toEqual(["ISO-a"]);
    expect(rowsB.map((r) => r.code).sort()).toEqual(["ISO-b"]);
    expect(rowsA.every((r) => r.organizationId === ORG_A)).toBe(true);
    expect(rowsB.every((r) => r.organizationId === ORG_B)).toBe(true);
  });
});