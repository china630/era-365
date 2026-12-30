import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createPrismaFiscalSaleQueueStore } from "./prisma-fiscal-sale-queue.js";

describe("createPrismaFiscalSaleQueueStore backlog discovery", () => {
  it("listBacklogDrainTargetsForOrganization filters by org and device", async () => {
    const orgA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const findMany = async (args: unknown) => {
      const query = args as {
        where?: { organizationId?: string; status?: { in: string[] } };
        distinct?: string[];
      };
      assert.equal(query.where?.organizationId, orgA);
      assert.deepEqual(query.distinct, ["fiscalDeviceId"]);
      return [{ organizationId: orgA, fiscalDeviceId: "kkm-a" }];
    };
    const store = createPrismaFiscalSaleQueueStore({ findMany } as never);
    const targets = await store.listBacklogDrainTargetsForOrganization(orgA);
    assert.deepEqual(targets, [{ organizationId: orgA, fiscalDeviceId: "kkm-a" }]);
  });

  it("returns empty when organizationId is blank", async () => {
    const store = createPrismaFiscalSaleQueueStore({
      findMany: async () => {
        throw new Error("should not query");
      },
    } as never);
    const targets = await store.listBacklogDrainTargetsForOrganization("  ");
    assert.deepEqual(targets, []);
  });
});