jest.mock("@/lib/dispatch-satellite-event", () => ({
  dispatchSatelliteEvent: jest.fn(),
}));
jest.mock("@/lib/prisma", () => ({ prisma: {} }));

import {
  resolveActivePolicyTimingMode,
  resolveEffectiveStockWriteOffTiming,
  isFnbTicketLineExternalRef,
} from "@era/satellite-kit/stock-write-off/timing";
import { resolveStockSku, isArtificialLineSku } from "@/lib/stock-write-off/stock-write-off-sku";
import { buildStockConsumptionLines } from "@/lib/stock-consumption";

describe("stock write-off PR6a", () => {
  it("resolves DEFAULT to night audit when hotel night audit is available", () => {
    expect(
      resolveEffectiveStockWriteOffTiming({ timingMode: "DEFAULT", nightAuditAvailable: true }),
    ).toBe("NIGHT_AUDIT");
    expect(
      resolveEffectiveStockWriteOffTiming({ timingMode: "DEFAULT", nightAuditAvailable: false }),
    ).toBe("IMMEDIATE");
  });

  it("does not emit artificial line-* SKUs", () => {
    expect(resolveStockSku({ recipeSku: null, plu: null })).toBeNull();
    expect(isArtificialLineSku("line-abc123")).toBe(true);
    const lines = buildStockConsumptionLines([
      {
        id: "l1",
        kitchenStatus: "FIRED",
        qty: 1,
        description: "Tea",
        menuItem: { recipeSku: null, plu: null },
      },
      {
        id: "l2",
        kitchenStatus: "FIRED",
        qty: 2,
        description: "Coffee",
        menuItem: { recipeSku: "SKU-1", plu: null },
      },
    ]);
    expect(lines).toEqual([{ sku: "SKU-1", qty: 2, description: "Coffee" }]);
  });

  it("keeps prior policy mode until pending effective date", () => {
    expect(
      resolveActivePolicyTimingMode(
        {
          timingMode: "LEGACY_PAY",
          pendingTimingMode: "NIGHT_AUDIT",
          pendingEffectiveOn: "2099-01-01",
        },
        "2026-12-30",
      ),
    ).toBe("LEGACY_PAY");
    expect(
      resolveActivePolicyTimingMode(
        {
          timingMode: "LEGACY_PAY",
          pendingTimingMode: "NIGHT_AUDIT",
          pendingEffectiveOn: "2026-12-30",
        },
        "2026-12-30",
      ),
    ).toBe("NIGHT_AUDIT");
  });

  it("detects folio externalRef from F&B ticket line", () => {
    expect(isFnbTicketLineExternalRef("ticket:line")).toBe(true);
    expect(isFnbTicketLineExternalRef("not-a-ref")).toBe(false);
  });
});