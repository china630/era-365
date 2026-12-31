jest.mock("@era/satellite-kit", () => ({
  resolveSatelliteStockWriteOffTiming: jest.fn(),
  SATELLITE_STOCK_WRITE_OFF_KEYS: { WHOLESALE: "industry_wholesale" },
}));

import { resolveSatelliteStockWriteOffTiming } from "@era/satellite-kit";
import { resolveWholesaleStockWriteOffTiming } from "@/lib/stock-write-off/stock-write-off-timing.service";

const resolveMock = resolveSatelliteStockWriteOffTiming as jest.MockedFunction<
  typeof resolveSatelliteStockWriteOffTiming
>;

describe("wholesale stock write-off timing", () => {
  beforeEach(() => {
    resolveMock.mockReset();
  });

  it("uses DISABLED when orchestrator has no policy row", async () => {
    resolveMock.mockImplementation(async (input) => ({
      effective: await input.legacyWithoutPolicy(),
      hasOrchestratorPolicy: false,
    }));
    const out = await resolveWholesaleStockWriteOffTiming("org-1");
    expect(out).toEqual({ effective: "DISABLED", hasOrchestratorPolicy: false });
  });
});