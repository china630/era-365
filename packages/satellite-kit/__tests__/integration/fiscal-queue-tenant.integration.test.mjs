/**
 * Two-org fiscal queue backlog discovery on isolated Postgres.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const integrationRoot = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../integration/fiscal-queue-tenant",
);
const clientPath = path.join(integrationRoot, "generated/fiscal-queue-client");

const url = process.env.SATELLITE_KIT_FISCAL_QUEUE_INTEGRATION_DATABASE_URL?.trim();
const suite = url ? describe : describe.skip;

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

/** @type {{ createPrismaFiscalSaleQueueStore: Function, prisma: object, runWithSatelliteTenant: Function }} */
let ctx;

suite("fiscal sale queue Postgres tenant isolation", () => {
  before(async () => {
    await import(path.join(integrationRoot, "global-setup.mjs")).then((m) => m.default());
    const { PrismaClient, Prisma } = require(clientPath);
    const { createPrismaFiscalSaleQueueStore } = await import(
      "../../dist/integration/prisma-fiscal-sale-queue.js"
    );
    const { createSatelliteTenantExtension } = await import(
      "../../dist/tenancy/satellite-tenant-extension.js",
    );
    const { asSatellitePrisma } = await import("../../dist/tenancy/satellite-prisma-types.js");
    const { runWithSatelliteTenant } = await import("../../dist/tenancy/satellite-tenant-context.js");

    const base = new PrismaClient({ datasources: { db: { url } } });
    const prisma = asSatellitePrisma(
      base.$extends(createSatelliteTenantExtension(Prisma)),
    );

    await runWithSatelliteTenant({ organizationId: ORG_A }, async () =>
      prisma.fiscalSaleQueue.deleteMany(),
    );
    await runWithSatelliteTenant({ organizationId: ORG_B }, async () =>
      prisma.fiscalSaleQueue.deleteMany(),
    );

    const seedRow = async (organizationId, fiscalDeviceId, documentRef) => {
      await prisma.fiscalSaleQueue.create({
        data: {
          organizationId,
          fiscalDeviceId,
          documentRef,
          intRef: "1",
          status: "PENDING",
          saleInputJson: "{}",
        },
      });
    };

    await runWithSatelliteTenant({ organizationId: ORG_A }, async () =>
      seedRow(ORG_A, "kkm-a", "pay:a1"),
    );
    await runWithSatelliteTenant({ organizationId: ORG_B }, async () =>
      seedRow(ORG_B, "kkm-b", "pay:b1"),
    );

    ctx = { createPrismaFiscalSaleQueueStore, prisma, runWithSatelliteTenant };
  });

  after(async () => {
    if (ctx?.prisma?.$disconnect) await ctx.prisma.$disconnect();
  });

  it("discovers backlog devices only for the bound org", async () => {
    const store = ctx.createPrismaFiscalSaleQueueStore(ctx.prisma.fiscalSaleQueue);

    const targetsA = await ctx.runWithSatelliteTenant({ organizationId: ORG_A }, async () =>
      store.listBacklogDrainTargetsForOrganization(ORG_A),
    );
    assert.deepEqual(targetsA, [{ organizationId: ORG_A, fiscalDeviceId: "kkm-a" }]);

    const targetsB = await ctx.runWithSatelliteTenant({ organizationId: ORG_B }, async () =>
      store.listBacklogDrainTargetsForOrganization(ORG_B),
    );
    assert.deepEqual(targetsB, [{ organizationId: ORG_B, fiscalDeviceId: "kkm-b" }]);
  });

  it("tenant filter blocks cross-org backlog discovery without ALS", async () => {
    const store = ctx.createPrismaFiscalSaleQueueStore(ctx.prisma.fiscalSaleQueue);
    await assert.rejects(() => store.listBacklogDrainTargetsForOrganization(ORG_A));
  });
});