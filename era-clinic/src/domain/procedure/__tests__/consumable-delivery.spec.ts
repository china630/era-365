import {
  planConsumableUsageRows,
  procedureRevenueEventLines,
  resolveConsumableDeliveryMode,
  shouldPublishDirectStockEvent,
} from "../consumable-delivery";

describe("consumable delivery mode", () => {
  it("keeps the historical split on AUTO", () => {
    expect(resolveConsumableDeliveryMode("AUTO", true)).toBe("NIGHT_AUDIT");
    expect(resolveConsumableDeliveryMode("AUTO", false)).toBe("DIRECT");
  });

  it("keeps stock off the revenue event when night audit owns it", () => {
    expect(procedureRevenueEventLines("NIGHT_AUDIT", [{ sku: "A" }])).toEqual([]);
    expect(procedureRevenueEventLines("DIRECT", [{ sku: "A" }])).toEqual([{ sku: "A" }]);
  });

  it("publishes the stock-only event only for a department on DIRECT", () => {
    expect(shouldPublishDirectStockEvent("DIRECT", true, 1)).toBe(true);
    expect(shouldPublishDirectStockEvent("DIRECT", false, 1)).toBe(false);
    expect(shouldPublishDirectStockEvent("NIGHT_AUDIT", true, 1)).toBe(false);
    expect(shouldPublishDirectStockEvent("DIRECT", true, 0)).toBe(false);
  });

  it("lets an explicit mode override the department split", () => {
    expect(resolveConsumableDeliveryMode("DIRECT", true)).toBe("DIRECT");
    expect(resolveConsumableDeliveryMode("NIGHT_AUDIT", false)).toBe("NIGHT_AUDIT");
  });
});

describe("consumable usage journal plan", () => {
  it("uses the same source key as the hotel outbox and skips empty lines", () => {
    const rows = planConsumableUsageRows({
      organizationId: "org-1",
      serviceKind: "PROCEDURE",
      serviceId: "type-1",
      sourceEntityType: "PROCEDURE_ORDER",
      sourceEntityId: "order-1",
      deliveryMode: "NIGHT_AUDIT",
      businessDate: "2026-12-14",
      lines: [
        { sku: "SKU-A", qty: 1 },
        { sku: " ", qty: 2 },
        { sku: "SKU-B", qty: 0 },
      ],
      keyForIndex: (index) => `clinic-proc:order-1:${index}`,
    });
    expect(rows).toEqual([
      expect.objectContaining({
        idempotencyKey: "clinic-proc:order-1:0",
        sku: "SKU-A",
        qty: 1,
        basis: "PER_SERVICE",
        deliveryMode: "NIGHT_AUDIT",
        businessDate: "2026-12-14",
      }),
    ]);
  });
});
