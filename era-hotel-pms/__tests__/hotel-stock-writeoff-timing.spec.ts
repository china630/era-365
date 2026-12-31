jest.mock("@era/satellite-kit", () => ({
  resolveSatelliteStockWriteOffTiming: jest.fn(),
  SATELLITE_STOCK_WRITE_OFF_KEYS: { HOTEL: "industry_hotel_pms" },
}));

import { resolveSatelliteStockWriteOffTiming } from "@era/satellite-kit";
import { resolveHotelStockWriteOffTiming } from "@/lib/stock-write-off/stock-write-off-timing.service";

const resolveMock = resolveSatelliteStockWriteOffTiming as jest.MockedFunction<
  typeof resolveSatelliteStockWriteOffTiming
>;

describe("hotel stock write-off timing", () => {
  beforeEach(() => {
    resolveMock.mockReset();
  });

  it("uses NIGHT_AUDIT when orchestrator has no policy row", async () => {
    resolveMock.mockImplementation(async (input) => ({
      effective: await input.legacyWithoutPolicy(),
      hasOrchestratorPolicy: false,
    }));
    const out = await resolveHotelStockWriteOffTiming("org-1");
    expect(out).toEqual({ effective: "NIGHT_AUDIT", hasOrchestratorPolicy: false });
  });
});