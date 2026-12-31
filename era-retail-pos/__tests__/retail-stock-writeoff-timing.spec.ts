jest.mock("@era/satellite-kit", () => ({
  resolveSatelliteStockWriteOffTiming: jest.fn(),
  SATELLITE_STOCK_WRITE_OFF_KEYS: { RETAIL: "industry_retail_pos" },
}));

import { resolveSatelliteStockWriteOffTiming } from "@era/satellite-kit";
import { resolveRetailStockWriteOffTiming } from "@/lib/stock-write-off/stock-write-off-timing.service";

const resolveMock = resolveSatelliteStockWriteOffTiming as jest.MockedFunction<
  typeof resolveSatelliteStockWriteOffTiming
>;

describe("retail stock write-off timing", () => {
  beforeEach(() => {
    resolveMock.mockReset();
  });

  it("uses LEGACY_PAY when orchestrator has no policy row", async () => {
    resolveMock.mockImplementation(async (input) => ({
      effective: await input.legacyWithoutPolicy(),
      hasOrchestratorPolicy: false,
    }));
    const out = await resolveRetailStockWriteOffTiming("org-1");
    expect(out).toEqual({ effective: "LEGACY_PAY", hasOrchestratorPolicy: false });
    expect(resolveMock).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: "org-1",
        satelliteKey: "industry_retail_pos",
        nightAuditAvailable: false,
      }),
    );
  });
});