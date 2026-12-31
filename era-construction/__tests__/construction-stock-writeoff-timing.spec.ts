jest.mock("@era/satellite-kit", () => ({
  resolveSatelliteStockWriteOffTiming: jest.fn(),
  SATELLITE_STOCK_WRITE_OFF_KEYS: { CONSTRUCTION: "industry_construction" },
}));

import { resolveSatelliteStockWriteOffTiming } from "@era/satellite-kit";
import { resolveConstructionStockWriteOffTiming } from "@/lib/stock-write-off/stock-write-off-timing.service";

const resolveMock = resolveSatelliteStockWriteOffTiming as jest.MockedFunction<
  typeof resolveSatelliteStockWriteOffTiming
>;

describe("construction stock write-off timing", () => {
  beforeEach(() => {
    resolveMock.mockReset();
  });

  it("uses DISABLED when orchestrator has no policy row", async () => {
    resolveMock.mockImplementation(async (input) => ({
      effective: await input.legacyWithoutPolicy(),
      hasOrchestratorPolicy: false,
    }));
    const out = await resolveConstructionStockWriteOffTiming("org-1");
    expect(out).toEqual({ effective: "DISABLED", hasOrchestratorPolicy: false });
  });
});