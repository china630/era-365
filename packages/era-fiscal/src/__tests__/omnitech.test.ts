import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  createMemoryFiscalSaleQueueStore,
  resetFiscalSaleQueueStoreForTests,
  setFiscalSaleQueueStore,
} from "../sale-queue";
import { OmnitechFiscalDriver, resetOmnitechRuntimeForTests } from "../drivers/omnitech";
import { resetOmnitechEndpointLocksForTests } from "../drivers/omnitech-queue";
import {
  mapItemVatPercent,
  saleTimeoutMs,
  sanitizeItemName,
  splitTenders,
} from "../drivers/omnitech-protocol";
import { OmnitechMockServer } from "./omnitech-mock-server";
import { validateFiscalDeviceCredentials } from "../credentials";
import { resolveFiscalDriverByProvider } from "../drivers/registry";
import { FISCAL_ERROR, FiscalError } from "../types";

function liveDriver(endpoint: string): OmnitechFiscalDriver {
  const driver = new OmnitechFiscalDriver();
  driver.setEndpoint(endpoint);
  driver.setApiCredentials("SuperApi", "test-pass");
  return driver;
}

describe("omnitech live mode", () => {
  const prev = process.env.ERA_FISCAL_LIVE;
  const prevUrl = process.env.ERA_FISCAL_OMNITECH_URL;

  beforeEach(() => {
    delete process.env.ERA_FISCAL_OMNITECH_URL;
    resetOmnitechRuntimeForTests();
    resetOmnitechEndpointLocksForTests();
    resetFiscalSaleQueueStoreForTests();
    setFiscalSaleQueueStore(createMemoryFiscalSaleQueueStore());
  });

  afterEach(() => {
    if (prev === undefined) delete process.env.ERA_FISCAL_LIVE;
    else process.env.ERA_FISCAL_LIVE = prev;
    if (prevUrl === undefined) delete process.env.ERA_FISCAL_OMNITECH_URL;
    else process.env.ERA_FISCAL_OMNITECH_URL = prevUrl;
  });

  it("throws in live mode when the endpoint is missing", async () => {
    process.env.ERA_FISCAL_LIVE = "true";
    const driver = new OmnitechFiscalDriver();
    await assert.rejects(
      () =>
        driver.fiscalize({
          documentRef: "pay-1",
          amount: 12,
          paymentMethod: "CASH",
        }),
      /ERA_FISCAL_LIVE=true/,
    );
  });

  it("still stubs a receipt when live mode is off and no endpoint is set", async () => {
    delete process.env.ERA_FISCAL_LIVE;
    const driver = new OmnitechFiscalDriver();
    const receipt = await driver.fiscalize({
      documentRef: "pay-2",
      amount: 12,
      paymentMethod: "CASH",
    });
    assert.match(receipt.receiptId, /^OMNI-/);
    assert.equal(receipt.driver, "omnitech-stub");
  });
});

describe("omnitech credential schema", () => {
  it("requires endpoint, apiUsername and apiPassword", () => {
    const missing = validateFiscalDeviceCredentials({
      providerId: "omnitech",
      endpoint: "",
      secrets: {},
    });
    assert.deepEqual(
      missing.map((i) => i.key).sort(),
      ["apiPassword", "apiUsername", "endpoint"],
    );
    const ok = validateFiscalDeviceCredentials({
      providerId: "omnitech",
      endpoint: "http://192.168.1.50:8989/v2",
      secrets: { apiUsername: "SuperApi", apiPassword: "x" },
    });
    assert.equal(ok.length, 0);
  });
});

describe("omnitech protocol helpers", () => {
  it("sanitizes forbidden item names and maps VAT rates", () => {
    assert.equal(sanitizeItemName('Tea "set"\n<script>'), "Tea set script");
    assert.equal(mapItemVatPercent(18), 18);
    assert.equal(mapItemVatPercent(0), 0);
    assert.equal(mapItemVatPercent(8), 8);
    assert.equal(mapItemVatPercent(2), 2);
  });

  it("uses 210s timeout only when card is routed to linked POS", () => {
    const cash = splitTenders([{ method: "CASH", amount: 10 }], null);
    assert.equal(saleTimeoutMs(cash, {}), 30_000);
    const external = splitTenders(
      [{ method: "CARD", amount: 10, entryMode: "EXTERNAL", external: { rrn: "99" } }],
      "pos-1",
    );
    assert.equal(external.cardRoutedToPos, false);
    assert.equal(saleTimeoutMs(external, {}), 30_000);
    const linked = splitTenders([{ method: "CARD", amount: 10 }], "pos-1");
    assert.equal(linked.cardRoutedToPos, true);
    assert.equal(saleTimeoutMs(linked, {}), 210_000);
  });
});

describe("omnitech mock API v2", () => {
  let mock: OmnitechMockServer;
  const prevTimeout = process.env.ERA_FISCAL_OMNITECH_TIMEOUT_MS;
  const prevPosTimeout = process.env.ERA_FISCAL_OMNITECH_POS_TIMEOUT_MS;

  beforeEach(async () => {
    resetOmnitechRuntimeForTests();
    resetOmnitechEndpointLocksForTests();
    resetFiscalSaleQueueStoreForTests();
    setFiscalSaleQueueStore(createMemoryFiscalSaleQueueStore());
    mock = new OmnitechMockServer();
    await mock.start();
  });

  afterEach(async () => {
    await mock.stop();
    if (prevTimeout === undefined) delete process.env.ERA_FISCAL_OMNITECH_TIMEOUT_MS;
    else process.env.ERA_FISCAL_OMNITECH_TIMEOUT_MS = prevTimeout;
    if (prevPosTimeout === undefined) delete process.env.ERA_FISCAL_OMNITECH_POS_TIMEOUT_MS;
    else process.env.ERA_FISCAL_OMNITECH_POS_TIMEOUT_MS = prevPosTimeout;
  });

  it("logs in, opens shift, reports, and reads status", async () => {
    const driver = liveDriver(mock.endpoint);
    const opened = await driver.openShift({
      organizationId: "org",
      fiscalDeviceId: "kkm-1",
    });
    assert.match(opened.reportId, /^OPEN-/);
    const status = await driver.status({
      organizationId: "org",
      fiscalDeviceId: "kkm-1",
    });
    assert.equal(status.online, true);
    const x = await driver.xReport({ organizationId: "org", fiscalDeviceId: "kkm-1" });
    assert.match(x.reportId, /^X-/);
    const z = await driver.zReport({ organizationId: "org", fiscalDeviceId: "kkm-1" });
    assert.match(z.reportId, /^Z-/);
    assert.equal(mock.loginCount, 1);
  });

  it("prints cash, card EXTERNAL, mixed tender and sanitizes names", async () => {
    const driver = liveDriver(mock.endpoint);
    const cash = await driver.sale({
      organizationId: "org",
      documentRef: "sale-cash",
      fiscalDeviceId: "kkm-1",
      lines: [{ name: 'Coffee "large"', qty: 1, unitPrice: 5, vatRate: 18 }],
      tenders: [{ method: "CASH", amount: 5 }],
    });
    assert.equal(cash.receiptId, "LONG-1");
    assert.equal(cash.fiscalMetadata?.shortId, "S1");
    assert.equal(cash.fiscalMetadata?.intRef, "sale-cash");
    assert.equal(mock.lastSaleBody?.pos_status, "false");
    assert.equal(
      (mock.lastSaleBody?.items as Array<{ itemName: string }>)[0]?.itemName,
      "Coffee large",
    );

    const card = await driver.sale({
      organizationId: "org",
      documentRef: "sale-card",
      fiscalDeviceId: "kkm-1",
      bankTerminalId: "pos-1",
      lines: [{ name: "Spa", qty: 1, unitPrice: 20, vatRate: 0 }],
      tenders: [
        {
          method: "CARD",
          amount: 20,
          entryMode: "EXTERNAL",
          external: { rrn: "RRN1" },
        },
      ],
    });
    assert.equal(card.fiscalMetadata?.documentNumber, "2");
    assert.equal(mock.lastSaleBody?.pos_status, "false");
    assert.equal(mock.lastSaleBody?.rrn, "RRN1");
    assert.equal(mock.lastSaleBody?.prev_doc_number, "1");

    const mixed = await driver.sale({
      organizationId: "org",
      documentRef: "sale-mixed",
      fiscalDeviceId: "kkm-1",
      lines: [
        { name: "A", qty: 1, unitPrice: 10, vatRate: 8 },
        { name: "B", qty: 1, unitPrice: 6, vatRate: 2 },
      ],
      tenders: [
        { method: "CASH", amount: 4 },
        { method: "CARD", amount: 12, entryMode: "EXTERNAL" },
      ],
    });
    assert.equal(mixed.receiptId, "LONG-3");
    assert.equal(mock.lastSaleBody?.cashSum, 4);
    assert.equal(mock.lastSaleBody?.cashlessSum, 12);
  });

  it("re-logins once after token expiry", async () => {
    mock = await restart(mock, { expireAfterOps: 1 });
    const driver = liveDriver(mock.endpoint);
    await driver.openShift({ organizationId: "org", fiscalDeviceId: "kkm-1" });
    const sale = await driver.sale({
      organizationId: "org",
      documentRef: "sale-relogin",
      fiscalDeviceId: "kkm-1",
      lines: [{ name: "Tea", qty: 1, unitPrice: 2 }],
      tenders: [{ method: "CASH", amount: 2 }],
    });
    assert.ok(sale.receiptId);
    assert.ok(mock.loginCount >= 2);
  });

  it("serializes concurrent sales on one endpoint", async () => {
    mock = await restart(mock, { saleDelayMs: 40 });
    const driver = liveDriver(mock.endpoint);
    const jobs = [1, 2, 3].map((n) =>
      driver.sale({
        organizationId: "org",
        documentRef: `sale-q-${n}`,
        fiscalDeviceId: "kkm-1",
        lines: [{ name: "Item", qty: 1, unitPrice: 1 }],
        tenders: [{ method: "CASH", amount: 1 }],
      }),
    );
    const results = await Promise.all(jobs);
    assert.equal(results.length, 3);
    assert.equal(mock.saleCount, 3);
    assert.equal(mock.maxConcurrent, 1);
  });

  it("rolls back and money-backs with parent ids and items", async () => {
    const driver = liveDriver(mock.endpoint);
    const sale = await driver.sale({
      organizationId: "org",
      documentRef: "sale-orig",
      fiscalDeviceId: "kkm-1",
      lines: [{ name: "Room", qty: 1, unitPrice: 50, vatRate: 18 }],
      tenders: [{ method: "CASH", amount: 50 }],
    });
    const voided = await driver.voidReceipt({
      organizationId: "org",
      documentRef: "void-orig",
      receiptId: sale.receiptId,
      fiscalDeviceId: "kkm-1",
      fiscalMetadata: sale.fiscalMetadata,
    });
    assert.ok(voided.receiptId);
    assert.equal(mock.lastRollbackBody?.document_id, sale.fiscalMetadata?.longId);

    const refunded = await driver.refund({
      organizationId: "org",
      documentRef: "refund-orig",
      originalReceiptId: sale.receiptId,
      amount: 50,
      fiscalDeviceId: "kkm-1",
      fiscalMetadata: sale.fiscalMetadata,
      lines: [{ name: "Room", qty: 1, unitPrice: 50, vatRate: 18 }],
      tenders: [{ method: "CASH", amount: 50 }],
    });
    assert.ok(refunded.receiptId);
    assert.equal(mock.lastRefundBody?.parentDocument, sale.fiscalMetadata?.longId);
    assert.equal(
      mock.lastRefundBody?.refund_short_document_id,
      sale.fiscalMetadata?.shortId,
    );
    assert.equal(
      String(mock.lastRefundBody?.refund_document_number),
      sale.fiscalMetadata?.documentNumber,
    );
  });

  it("recovers a printed receipt after the HTTP connection drops", async () => {
    process.env.ERA_FISCAL_OMNITECH_TIMEOUT_MS = "500";
    mock = await restart(mock, { dropAfterPrint: true });
    const driver = liveDriver(mock.endpoint);
    const sale = await driver.sale({
      organizationId: "org",
      documentRef: "sale-drop",
      fiscalDeviceId: "kkm-1",
      lines: [{ name: "Drop", qty: 1, unitPrice: 3 }],
      tenders: [{ method: "CASH", amount: 3 }],
    });
    assert.equal(sale.fiscalMetadata?.intRef, "sale-drop");
    assert.equal(mock.saleCount, 1);
    const last = await driver.lastReceipt({
      organizationId: "org",
      fiscalDeviceId: "kkm-1",
    });
    assert.equal(last?.fiscalMetadata?.intRef, "sale-drop");
    const hist = await driver.history({
      organizationId: "org",
      fiscalDeviceId: "kkm-1",
      intRef: "sale-drop",
    });
    assert.equal(hist.length, 1);
  });

  it("throws SALE_UNCONFIRMED when timeout recovery finds nothing", async () => {
    process.env.ERA_FISCAL_OMNITECH_TIMEOUT_MS = "80";
    mock = await restart(mock, { saleDelayMs: 250 });
    const driver = liveDriver(mock.endpoint);
    await assert.rejects(
      () =>
        driver.sale({
          organizationId: "org",
          documentRef: "sale-slow",
          fiscalDeviceId: "kkm-1",
          lines: [{ name: "Slow", qty: 1, unitPrice: 3 }],
          tenders: [{ method: "CASH", amount: 3 }],
        }),
      (e: unknown) =>
        e instanceof FiscalError && e.code === FISCAL_ERROR.SALE_UNCONFIRMED,
    );
  });

  it("sends prepay check_type 34 when receiptKind is PREPAY", async () => {
    const driver = liveDriver(mock.endpoint);
    await driver.openShift({ organizationId: "org", fiscalDeviceId: "kkm-1" });
    await driver.sale({
      organizationId: "org",
      documentRef: "deposit-prepay",
      fiscalDeviceId: "kkm-1",
      receiptKind: "PREPAY",
      lines: [{ name: "Deposit", qty: 1, unitPrice: 25 }],
      tenders: [{ method: "CASH", amount: 25 }],
    });
    assert.equal(mock.saleCount, 1);
    const last = mock.receipts.at(-1);
    assert.equal(last?.check_type, 34);
  });

  it("applies prepayment on sale with parents per API 6.20", async () => {
    const driver = liveDriver(mock.endpoint);
    await driver.openShift({ organizationId: "org", fiscalDeviceId: "kkm-1" });
    const prepay = await driver.sale({
      organizationId: "org",
      documentRef: "deposit-prepay-apply",
      fiscalDeviceId: "kkm-1",
      receiptKind: "PREPAY",
      lines: [{ name: "Deposit", qty: 1, unitPrice: 100, vatRate: 18 }],
      tenders: [{ method: "CASH", amount: 100 }],
    });
    const parentLong = prepay.fiscalMetadata?.longId;
    assert.ok(parentLong);
    const applied = await driver.sale({
      organizationId: "org",
      documentRef: "settle-with-prepay",
      fiscalDeviceId: "kkm-1",
      prepaymentSum: 100,
      prepaymentParents: [parentLong as string],
      lines: [{ name: "Goods", qty: 1, unitPrice: 990, vatRate: 18 }],
      tenders: [
        { method: "CASH", amount: 90 },
        { method: "CARD", amount: 800, entryMode: "EXTERNAL", external: { rrn: "RRN-P" } },
      ],
    });
    assert.ok(applied.receiptId);
    assert.equal(mock.lastSaleBody?.sum, 890);
    assert.deepEqual(
      (mock.lastSaleBody?.items as Array<{ itemSum: number }>)[0]?.itemSum,
      990,
    );
    assert.equal(mock.lastSaleBody?.prepaymentSum, 100);
    assert.equal(mock.lastSaleBody?.incomingSum, 90);
    assert.deepEqual(mock.lastSaleBody?.parents, [parentLong]);
  });

  it("issues prepay-only offset sale when tenders are empty", async () => {
    const driver = liveDriver(mock.endpoint);
    await driver.openShift({ organizationId: "org", fiscalDeviceId: "kkm-1" });
    const prepay = await driver.sale({
      organizationId: "org",
      documentRef: "deposit-full",
      fiscalDeviceId: "kkm-1",
      receiptKind: "PREPAY",
      lines: [{ name: "Deposit", qty: 1, unitPrice: 50 }],
      tenders: [{ method: "CASH", amount: 50 }],
    });
    const offset = await driver.sale({
      organizationId: "org",
      documentRef: "settle-prepay-only",
      fiscalDeviceId: "kkm-1",
      prepaymentSum: 50,
      prepaymentParents: [prepay.fiscalMetadata?.longId ?? ""],
      lines: [{ name: "Stay", qty: 1, unitPrice: 50 }],
      tenders: [],
    });
    assert.ok(offset.receiptId);
    assert.equal(mock.lastSaleBody?.sum, 0);
    assert.equal(mock.lastSaleBody?.cashSum, 0);
    assert.equal(mock.lastSaleBody?.prepaymentSum, 50);
  });

  it("history requires date_start and date_end", async () => {
    const driver = liveDriver(mock.endpoint);
    await driver.openShift({ organizationId: "org", fiscalDeviceId: "kkm-1" });
    await driver.sale({
      organizationId: "org",
      documentRef: "hist-1",
      fiscalDeviceId: "kkm-1",
      lines: [{ name: "H", qty: 1, unitPrice: 1 }],
      tenders: [{ method: "CASH", amount: 1 }],
    });
    const hist = await driver.history({
      organizationId: "org",
      fiscalDeviceId: "kkm-1",
      intRef: "hist-1",
    });
    assert.equal(hist.length, 1);
  });

  it("hydrates username credentials from the device directory row", async () => {
    const driver = resolveFiscalDriverByProvider("omnitech", {
      id: "kkm-1",
      organizationId: "org",
      kind: "FISCAL_KKM",
      providerId: "omnitech",
      label: "Till",
      status: "active",
      endpoint: mock.endpoint,
      secrets: { apiUsername: "SuperApi", apiPassword: "test-pass" },
    }) as OmnitechFiscalDriver;
    const sale = await driver.sale({
      organizationId: "org",
      documentRef: "sale-dir",
      fiscalDeviceId: "kkm-1",
      lines: [{ name: "Dir", qty: 1, unitPrice: 1 }],
      tenders: [{ method: "CASH", amount: 1 }],
    });
    assert.equal(sale.driver, "omnitech-http");
  });
});

async function restart(
  current: OmnitechMockServer,
  opts: ConstructorParameters<typeof OmnitechMockServer>[0],
): Promise<OmnitechMockServer> {
  await current.stop();
  resetOmnitechRuntimeForTests();
  const next = new OmnitechMockServer(opts);
  await next.start();
  return next;
}
