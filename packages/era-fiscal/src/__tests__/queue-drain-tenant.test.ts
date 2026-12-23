import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import {
  createMemoryDeviceDirectory,
  resetDeviceDirectoryForTests,
  setDeviceDirectory,
} from "../device-directory";
import {
  drainAllFiscalSaleQueueBacklog,
  setFiscalSaleQueueDrainContextForTests,
  stopFiscalSaleQueueBackgroundDrainForTests,
} from "../queue-drain";
import {
  createMemoryFiscalSaleQueueStore,
  resetFiscalSaleQueueStoreForTests,
  setFiscalSaleQueueStore,
  type FiscalSaleQueueRecord,
  type FiscalSaleQueueStore,
} from "../sale-queue";
import type { SaleInput } from "../types";

class SatelliteOrganizationUnboundError extends Error {
  constructor() {
    super("Satellite organizationId is not bound");
    this.name = "SatelliteOrganizationUnboundError";
  }
}

function createTenantBoundMemoryStore(tenantRef: {
  organizationId?: string;
}): FiscalSaleQueueStore {
  const inner = createMemoryFiscalSaleQueueStore();
  const requireTenant = () => {
    if (!tenantRef.organizationId?.trim()) {
      throw new SatelliteOrganizationUnboundError();
    }
    return tenantRef.organizationId;
  };
  return {
    ...inner,
    async listBacklogForDevice(fiscalDeviceId: string) {
      requireTenant();
      return inner.listBacklogForDevice(fiscalDeviceId);
    },
    async get(organizationId, documentRef, fiscalDeviceId) {
      requireTenant();
      return inner.get(organizationId, documentRef, fiscalDeviceId);
    },
    async upsertPending(input) {
      requireTenant();
      return inner.upsertPending(input);
    },
    async markCompleted(organizationId, documentRef, fiscalDeviceId, result) {
      requireTenant();
      return inner.markCompleted(organizationId, documentRef, fiscalDeviceId, result);
    },
    async markWaiting(organizationId, documentRef, fiscalDeviceId, lastError) {
      requireTenant();
      return inner.markWaiting(organizationId, documentRef, fiscalDeviceId, lastError);
    },
    async markManualReview(organizationId, documentRef, fiscalDeviceId, reason) {
      requireTenant();
      return inner.markManualReview(organizationId, documentRef, fiscalDeviceId, reason);
    },
    async tryAcquireForSend(organizationId, documentRef, fiscalDeviceId) {
      requireTenant();
      return inner.tryAcquireForSend(organizationId, documentRef, fiscalDeviceId);
    },
    async releaseInFlight(organizationId, documentRef, fiscalDeviceId, status) {
      requireTenant();
      return inner.releaseInFlight(organizationId, documentRef, fiscalDeviceId, status);
    },
    async tryAcquireStaleInFlight(
      organizationId,
      documentRef,
      fiscalDeviceId,
      staleAfterMs,
    ) {
      requireTenant();
      return inner.tryAcquireStaleInFlight(
        organizationId,
        documentRef,
        fiscalDeviceId,
        staleAfterMs,
      );
    },
    async lastPrevDocNumber(fiscalDeviceId) {
      requireTenant();
      return inner.lastPrevDocNumber(fiscalDeviceId);
    },
    async rememberPrevDocNumber(fiscalDeviceId, documentNumber) {
      requireTenant();
      return inner.rememberPrevDocNumber(fiscalDeviceId, documentNumber);
    },
    async listWaitingForDevice(fiscalDeviceId) {
      requireTenant();
      return inner.listWaitingForDevice(fiscalDeviceId);
    },
    async listDevicesWithBacklog() {
      requireTenant();
      return inner.listDevicesWithBacklog();
    },
    async listBacklogDrainTargets() {
      return inner.listBacklogDrainTargets();
    },
  };
}

const saleInput = (organizationId: string, documentRef: string): SaleInput => ({
  organizationId,
  documentRef,
  lines: [{ name: "Item", qty: 1, unitPrice: 1 }],
  tenders: [{ method: "CASH", amount: 1 }],
});

async function seedBacklogRow(
  store: FiscalSaleQueueStore,
  row: {
    organizationId: string;
    fiscalDeviceId: string;
    documentRef: string;
  },
): Promise<void> {
  await store.upsertPending({
    organizationId: row.organizationId,
    fiscalDeviceId: row.fiscalDeviceId,
    documentRef: row.documentRef,
    intRef: "1",
    saleInput: saleInput(row.organizationId, row.documentRef),
  });
}

describe("fiscal sale queue background drain tenant", () => {
  beforeEach(() => {
    stopFiscalSaleQueueBackgroundDrainForTests();
    resetDeviceDirectoryForTests();
    resetFiscalSaleQueueStoreForTests();
    setFiscalSaleQueueDrainContextForTests(undefined);
  });

  it("discovers backlog without ambient tenant and drains each org inside runInOrganization", async () => {
    const tenantRef: { organizationId?: string } = {};
    const store = createTenantBoundMemoryStore(tenantRef);
    const orgA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const orgB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

    tenantRef.organizationId = orgA;
    await seedBacklogRow(store, {
      organizationId: orgA,
      fiscalDeviceId: "kkm-a",
      documentRef: "pay:a1",
    });
    tenantRef.organizationId = orgB;
    await seedBacklogRow(store, {
      organizationId: orgB,
      fiscalDeviceId: "kkm-b",
      documentRef: "pay:b1",
    });
    tenantRef.organizationId = undefined;

    const directory = createMemoryDeviceDirectory();
    for (const org of [orgA, orgB]) {
      directory.upsert({
        id: org === orgA ? "kkm-a" : "kkm-b",
        organizationId: org,
        kind: "FISCAL_KKM",
        providerId: "mock",
        label: "Till",
        status: "active",
      });
    }
    setDeviceDirectory(directory);
    setFiscalSaleQueueStore(store);

    const drainTenants: string[] = [];
    setFiscalSaleQueueDrainContextForTests({
      runInOrganization: async (organizationId, fn) => {
        const prev = tenantRef.organizationId;
        tenantRef.organizationId = organizationId;
        try {
          drainTenants.push(organizationId);
          return await fn();
        } finally {
          tenantRef.organizationId = prev;
        }
      },
    });

    const touched = await drainAllFiscalSaleQueueBacklog();
    assert.ok(touched >= 2);
    assert.deepEqual(drainTenants.sort(), [orgA, orgB].sort());
    assert.equal(tenantRef.organizationId, undefined);
  });

  it("does not call tenant-bound listBacklogForDevice until runInOrganization binds org", async () => {
    const tenantRef: { organizationId?: string } = {};
    const store = createTenantBoundMemoryStore(tenantRef);
    const orgA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

    tenantRef.organizationId = orgA;
    await seedBacklogRow(store, {
      organizationId: orgA,
      fiscalDeviceId: "kkm-a",
      documentRef: "pay:a1",
    });
    tenantRef.organizationId = undefined;

    const directory = createMemoryDeviceDirectory();
    directory.upsert({
      id: "kkm-a",
      organizationId: orgA,
      kind: "FISCAL_KKM",
      providerId: "mock",
      label: "Till",
      status: "active",
    });
    setDeviceDirectory(directory);
    setFiscalSaleQueueStore(store);

    setFiscalSaleQueueDrainContextForTests({
      runInOrganization: async (organizationId, fn) => {
        assert.equal(tenantRef.organizationId, undefined);
        tenantRef.organizationId = organizationId;
        try {
          return await fn();
        } finally {
          tenantRef.organizationId = undefined;
        }
      },
    });

    await assert.doesNotReject(drainAllFiscalSaleQueueBacklog());
  });
});