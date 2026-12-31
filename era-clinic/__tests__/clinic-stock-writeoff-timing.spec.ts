import {
  clinicDeliveryFromStockTiming,
} from "@/lib/stock-write-off/stock-write-off-timing.service";

describe("clinic stock write-off timing map", () => {
  it("keeps legacy delivery when orchestrator has no row", () => {
    const mapped = clinicDeliveryFromStockTiming({
      effective: "IMMEDIATE",
      hasOrchestratorPolicy: false,
      legacyDelivery: "NIGHT_AUDIT",
    });
    expect(mapped).toEqual({ delivery: "NIGHT_AUDIT", stockDisabled: false });
  });

  it("maps orchestrator NIGHT_AUDIT to clinic night audit delivery", () => {
    expect(
      clinicDeliveryFromStockTiming({
        effective: "NIGHT_AUDIT",
        hasOrchestratorPolicy: true,
        legacyDelivery: "DIRECT",
      }).delivery,
    ).toBe("NIGHT_AUDIT");
  });

  it("maps IMMEDIATE to DIRECT and DISABLED skips stock", () => {
    expect(
      clinicDeliveryFromStockTiming({
        effective: "IMMEDIATE",
        hasOrchestratorPolicy: true,
        legacyDelivery: "NIGHT_AUDIT",
      }).delivery,
    ).toBe("DIRECT");
    expect(
      clinicDeliveryFromStockTiming({
        effective: "DISABLED",
        hasOrchestratorPolicy: true,
        legacyDelivery: "DIRECT",
      }).stockDisabled,
    ).toBe(true);
  });
});