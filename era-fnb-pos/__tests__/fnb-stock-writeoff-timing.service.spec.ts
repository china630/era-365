jest.mock("@era/satellite-kit", () => ({
  fetchStockWriteOffPolicy: jest.fn(),
  resolveActivePolicyTimingMode: jest.requireActual("@era/satellite-kit/stock-write-off/timing")
    .resolveActivePolicyTimingMode,
  resolveEffectiveStockWriteOffTiming: jest.requireActual("@era/satellite-kit/stock-write-off/timing")
    .resolveEffectiveStockWriteOffTiming,
  SATELLITE_STOCK_WRITE_OFF_KEYS: { FNB: "industry_fnb_pos" },
}));

jest.mock("@/lib/fnb-settings", () => ({
  getFnbSetting: jest.fn(),
}));

jest.mock("@/lib/fnb-org-profile", () => ({
  getFnbOrgProfile: jest.fn(),
}));

import { fetchStockWriteOffPolicy } from "@era/satellite-kit";
import { getFnbSetting } from "@/lib/fnb-settings";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";
import { resolveFnbStockWriteOffTiming } from "@/lib/stock-write-off/stock-write-off-timing.service";

const fetchPolicy = fetchStockWriteOffPolicy as jest.MockedFunction<typeof fetchStockWriteOffPolicy>;
const getSetting = getFnbSetting as jest.MockedFunction<typeof getFnbSetting>;
const getProfile = getFnbOrgProfile as jest.MockedFunction<typeof getFnbOrgProfile>;

const org = "00000000-0000-4000-8000-0000000000aa";

describe("resolveFnbStockWriteOffTiming (spec §28.3.5)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getProfile.mockResolvedValue({ hotelMode: true, edition: "fnb", activeModules: [] } as never);
  });

  it("keeps legacy pay for pre-policy tenants with consumption enabled", async () => {
    fetchPolicy.mockResolvedValue(null);
    getSetting.mockResolvedValue(true);
    await expect(resolveFnbStockWriteOffTiming(org)).resolves.toBe("LEGACY_PAY");
  });

  it("keeps disabled stock for pre-policy tenants without consumption", async () => {
    fetchPolicy.mockResolvedValue(null);
    getSetting.mockResolvedValue(false);
    await expect(resolveFnbStockWriteOffTiming(org)).resolves.toBe("DISABLED");
  });

  it("applies DEFAULT rules only after orchestrator policy row exists", async () => {
    fetchPolicy.mockResolvedValue({
      organizationId: org,
      satelliteKey: "industry_fnb_pos",
      timingMode: "DEFAULT",
      pendingTimingMode: null,
      pendingEffectiveOn: null,
    });
    getSetting.mockResolvedValue(true);
    getProfile.mockResolvedValue({ hotelMode: true, edition: "fnb", activeModules: [] } as never);
    await expect(resolveFnbStockWriteOffTiming(org)).resolves.toBe("NIGHT_AUDIT");

    getProfile.mockResolvedValue({ hotelMode: false, edition: "fnb", activeModules: [] } as never);
    await expect(resolveFnbStockWriteOffTiming(org)).resolves.toBe("IMMEDIATE");
  });

  it("honours pending policy until next Baku day (§28.3.6 via orch row)", async () => {
    fetchPolicy.mockResolvedValue({
      organizationId: org,
      satelliteKey: "industry_fnb_pos",
      timingMode: "LEGACY_PAY",
      pendingTimingMode: "NIGHT_AUDIT",
      pendingEffectiveOn: "2099-01-01",
    });
    getSetting.mockResolvedValue(true);
    await expect(resolveFnbStockWriteOffTiming(org)).resolves.toBe("LEGACY_PAY");
  });
});