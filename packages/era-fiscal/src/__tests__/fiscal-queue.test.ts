import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import { saleForSatellite } from "../facade";
import {
  createMemoryDeviceDirectory,
  resetDeviceDirectoryForTests,
  setDeviceDirectory,
} from "../device-directory";
import {
  createMemoryFiscalSaleQueueStore,
  resetFiscalSaleQueueStoreForTests,
  setFiscalSaleQueueStore,
} from "../sale-queue";
import { resetIdempotencyStoreForTests } from "../idempotency";

describe("fiscal sale queue", () => {
  beforeEach(() => {
    resetDeviceDirectoryForTests();
    resetIdempotencyStoreForTests();
    resetFiscalSaleQueueStoreForTests();
    const directory = createMemoryDeviceDirectory();
    directory.upsert({
      id: "kkm-1",
      organizationId: "org-q",
      kind: "FISCAL_KKM",
      providerId: "mock",
      label: "Till",
      status: "active",
    });
    setDeviceDirectory(directory);
    setFiscalSaleQueueStore(createMemoryFiscalSaleQueueStore());
  });

  it("deduplicates sale by documentRef when the queue store is enabled", async () => {
    const input = {
      organizationId: "org-q",
      documentRef: "pay:abc",
      fiscalDeviceId: "kkm-1",
      lines: [{ name: "Pay", qty: 1, unitPrice: 10 }],
      tenders: [{ method: "CASH", amount: 10 }],
    };
    const first = await saleForSatellite(input);
    const second = await saleForSatellite(input);
    if ("skipped" in first || "skipped" in second) throw new Error("unexpected skip");
    assert.equal(first.receiptId, second.receiptId);
  });
});