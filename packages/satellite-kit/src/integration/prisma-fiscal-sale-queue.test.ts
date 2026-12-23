import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createPrismaFiscalSaleQueueStore } from "./prisma-fiscal-sale-queue.js";

describe("createPrismaFiscalSaleQueueStore backlog discovery", () => {
  it("uses discoverDelegate for listBacklogDrainTargets without tenant context", async () => {
    const tenantScopedFindMany = async () => {
      throw new Error("SatelliteOrganizationUnboundError");
    };
    const discoverRows = [
      { organizationId: "org-a", fiscalDeviceId: "kkm-1" },
      { organizationId: "org-b", fiscalDeviceId: "kkm-2" },
    ];
    const discoverFindMany = async (args: unknown) => {
      const query = args as {
        where?: unknown;
        distinct?: string[];
        select?: { organizationId?: boolean; fiscalDeviceId?: boolean };
      };
      assert.deepEqual(query.distinct, ["organizationId", "fiscalDeviceId"]);
      return discoverRows;
    };
    const store = createPrismaFiscalSaleQueueStore(
      { findMany: tenantScopedFindMany } as never,
      {
        discoverDelegate: { findMany: discoverFindMany } as never,
      },
    );
    const targets = await store.listBacklogDrainTargets();
    assert.deepEqual(targets, discoverRows);
  });

  it("defers discoverDelegate factory until listBacklogDrainTargets runs", async () => {
    let constructed = 0;
    const store = createPrismaFiscalSaleQueueStore(
      { findMany: async () => [] } as never,
      {
        discoverDelegate: () => {
          constructed += 1;
          return {
            findMany: async () => [{ organizationId: "org-a", fiscalDeviceId: "kkm-1" }],
          } as never;
        },
      },
    );
    assert.equal(constructed, 0);
    const targets = await store.listBacklogDrainTargets();
    assert.equal(constructed, 1);
    assert.deepEqual(targets, [{ organizationId: "org-a", fiscalDeviceId: "kkm-1" }]);
  });
});