import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import { deterministicIntRef } from "../drivers/omnitech-protocol";
import { executeQueuedDriverSale } from "../queued-sale";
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

  it("looks up history before resending a PENDING row after crash", async () => {
    const saleInput = {
      organizationId: "org-q",
      documentRef: "pay:crash-1",
      fiscalDeviceId: "kkm-1",
      lines: [{ name: "Pay", qty: 1, unitPrice: 10 }],
      tenders: [{ method: "CASH", amount: 10 }],
    };
    const store = createMemoryFiscalSaleQueueStore();
    setFiscalSaleQueueStore(store);
    const intRef = deterministicIntRef(saleInput.documentRef);
    await store.upsertPending({
      organizationId: saleInput.organizationId,
      fiscalDeviceId: saleInput.fiscalDeviceId,
      documentRef: saleInput.documentRef,
      intRef,
      saleInput,
    });
    let saleCalls = 0;
    const driver = {
      name: "omnitech",
      history: async () => [
        { documentNumber: "9", shortId: "S9", intRef, longId: "L9" },
      ],
      sale: async () => {
        saleCalls += 1;
        return {
          receiptId: "OMNI-new",
          qrPayload: null,
          driver: "omnitech-http",
          fiscalDeviceId: "kkm-1",
          fiscalMetadata: { documentNumber: "10", intRef: "pay-crash-1" },
        };
      },
    };
    const result = await executeQueuedDriverSale(
      driver as never,
      saleInput as never,
    );
    assert.equal(saleCalls, 0);
    assert.equal(result.fiscalMetadata?.documentNumber, "9");
  });

  it("does not drain a row while sale is IN_FLIGHT", async () => {
    const saleInput = {
      organizationId: "org-q",
      documentRef: "pay:in-flight",
      fiscalDeviceId: "kkm-1",
      lines: [{ name: "Pay", qty: 1, unitPrice: 10 }],
      tenders: [{ method: "CASH", amount: 10 }],
    };
    const store = createMemoryFiscalSaleQueueStore();
    setFiscalSaleQueueStore(store);
    const intRef = deterministicIntRef(saleInput.documentRef);
    await store.upsertPending({
      organizationId: saleInput.organizationId,
      fiscalDeviceId: saleInput.fiscalDeviceId,
      documentRef: saleInput.documentRef,
      intRef,
      saleInput,
    });
    await store.tryAcquireForSend(
      saleInput.organizationId,
      saleInput.documentRef,
      saleInput.fiscalDeviceId,
    );
    let saleCalls = 0;
    const driver = {
      name: "omnitech",
      history: async () => [],
      sale: async () => {
        saleCalls += 1;
        return {
          receiptId: "OMNI-x",
          qrPayload: null,
          driver: "omnitech-http",
          fiscalDeviceId: "kkm-1",
        };
      },
    };
    await assert.rejects(
      () => executeQueuedDriverSale(driver as never, saleInput as never),
      (e: unknown) =>
        e instanceof Error && /already in flight/.test(e.message),
    );
    assert.equal(saleCalls, 0);
  });
});