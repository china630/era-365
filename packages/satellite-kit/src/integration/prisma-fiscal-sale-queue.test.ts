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
});