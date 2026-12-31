import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import os from "node:os";
import path from "node:path";
import {
  drainAllFiscalSaleQueueBacklog,
  resetFiscalSaleQueueStoreForTests,
  setFiscalSaleQueueDrainContextForTests,
  setFiscalSaleQueueStore,
  stopFiscalSaleQueueBackgroundDrainForTests,
  type FiscalSaleQueueStore,
} from "@era/fiscal";
import { createFiscalSaleQueueDrainContext } from "./fiscal-sale-queue-drain-context.js";
import {
  applySatelliteRuntimeConfig,
  resetRuntimeConfigForTests,
} from "../tenancy/runtime-config-core.js";
import { resetOrganizationBindForTests } from "../tenancy/organization-bind-core.js";

const bound = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

const noopFiscalQueueStore: FiscalSaleQueueStore = {
  async listBacklogDrainTargetsForOrganization() {
    return [];
  },
  async listBacklogForDevice() {
    return [];
  },
  async get() {
    return undefined;
  },
  async upsertPending() {
    throw new Error("not used");
  },
  async markCompleted() {
    throw new Error("not used");
  },
  async markWaiting() {
    throw new Error("not used");
  },
  async markManualReview() {
    throw new Error("not used");
  },
  async tryAcquireForSend() {
    return false;
  },
  async releaseInFlight() {
    throw new Error("not used");
  },
  async tryAcquireStaleInFlight() {
    return false;
  },
  async lastPrevDocNumber() {
    return undefined;
  },
  async rememberPrevDocNumber() {},
  async listWaitingForDevice() {
    return [];
  },
  async listDevicesWithBacklogForOrganization() {
    return [];
  },
};
const envKeys = [
  "ERA_SATELLITE_ORGANIZATION_ID",
  "ERA_RUNTIME_CONFIG_FILE",
  "ERA_ORG_BIND_FILE",
] as const;

describe("fiscal sale queue drain org list by topology", () => {
  beforeEach(() => {
    stopFiscalSaleQueueBackgroundDrainForTests();
    setFiscalSaleQueueStore(noopFiscalQueueStore);
    for (const k of envKeys) delete process.env[k];
    process.env.ERA_RUNTIME_CONFIG_FILE = path.join(
      os.tmpdir(),
      `era-runtime-fiscal-drain-${process.pid}-${Date.now()}.json`,
    );
    process.env.ERA_ORG_BIND_FILE = path.join(
      os.tmpdir(),
      `era-org-bind-fiscal-drain-${process.pid}-${Date.now()}.json`,
    );
  });

  afterEach(async () => {
    stopFiscalSaleQueueBackgroundDrainForTests();
    resetFiscalSaleQueueStoreForTests();
    setFiscalSaleQueueDrainContextForTests(undefined);
    await resetRuntimeConfigForTests();
    resetOrganizationBindForTests();
    for (const k of envKeys) delete process.env[k];
  });

  it("unconfigured topology (null): uses process bind, ignores pool fetcher", async () => {
    await resetRuntimeConfigForTests();
    process.env.ERA_SATELLITE_ORGANIZATION_ID = bound;
    let poolCalled = false;
    const seen: string[] = [];
    setFiscalSaleQueueDrainContextForTests({
      ...createFiscalSaleQueueDrainContext({
        fetchPoolOrganizationIds: async () => {
          poolCalled = true;
          return ["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"];
        },
      }),
      runInOrganization: async (organizationId, fn) => {
        seen.push(organizationId);
        return fn();
      },
    });
    const summary = await drainAllFiscalSaleQueueBacklog();
    assert.equal(poolCalled, false);
    assert.deepEqual(seen, [bound]);
    assert.deepEqual(summary.orgFailures, []);
  });

  it("unconfigured + unbound: org list fails closed → no drain work", async () => {
    await resetRuntimeConfigForTests();
    setFiscalSaleQueueDrainContextForTests(
      createFiscalSaleQueueDrainContext({
        fetchPoolOrganizationIds: async () => ["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"],
      }),
    );
    const summary = await drainAllFiscalSaleQueueBacklog();
    assert.equal(summary.touched, 0);
    assert.deepEqual(summary.orgFailures, []);
  });

  for (const topology of ["DEDICATED", "ONPREM"] as const) {
    it(`${topology}: bound org only, pool fetcher not called`, async () => {
      await applySatelliteRuntimeConfig({
        config: { deploymentTopology: topology },
        updatedBy: "test",
      });
      process.env.ERA_SATELLITE_ORGANIZATION_ID = bound;
      let poolCalled = false;
      const seen: string[] = [];
      setFiscalSaleQueueDrainContextForTests({
        ...createFiscalSaleQueueDrainContext({
          fetchPoolOrganizationIds: async () => {
            poolCalled = true;
            return ["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"];
          },
        }),
        runInOrganization: async (organizationId, fn) => {
          seen.push(organizationId);
          return fn();
        },
      });
      await drainAllFiscalSaleQueueBacklog();
      assert.equal(poolCalled, false);
      assert.deepEqual(seen, [bound]);
    });
  }

  it("SHARED: empty registry → no drain (same fail-closed as cron 503 path)", async () => {
    await applySatelliteRuntimeConfig({
      config: { deploymentTopology: "SHARED" },
      updatedBy: "test",
    });
    setFiscalSaleQueueDrainContextForTests(
      createFiscalSaleQueueDrainContext({
        fetchPoolOrganizationIds: async () => [],
      }),
    );
    const summary = await drainAllFiscalSaleQueueBacklog();
    assert.equal(summary.touched, 0);
  });
});