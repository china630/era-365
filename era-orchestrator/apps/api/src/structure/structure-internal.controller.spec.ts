import { StructureInternalController } from "./structure-internal.controller";
import { assertMatchingServiceToken } from "../common/utils/internal-service-token.util";
import { StructureService } from "./structure.service";

jest.mock("../common/utils/internal-service-token.util", () => ({
  assertMatchingServiceToken: jest.fn(),
}));

describe("StructureInternalController", () => {
  const structure = {
    backfillFnbCommercialOutlets: jest.fn(),
    upsertOutletFromSatellite: jest.fn(),
  };
  const controller = new StructureInternalController(structure as unknown as StructureService);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("uses managed-secret token matcher on sync-fnb", async () => {
    structure.backfillFnbCommercialOutlets.mockResolvedValue({ ok: true });
    await controller.syncFnbOutlets("Bearer tok", "tok", { organizationId: "org-1" });
    expect(assertMatchingServiceToken).toHaveBeenCalledWith("Bearer tok", "tok");
    expect(structure.backfillFnbCommercialOutlets).toHaveBeenCalledWith("org-1");
  });

  it("uses managed-secret token matcher on upsert", async () => {
    const body = {
      organizationId: "org-1",
      satelliteKey: "industry_fnb_pos",
      code: "FNB-X",
      name: "X",
    };
    structure.upsertOutletFromSatellite.mockResolvedValue({ id: "1" });
    await controller.upsertOutlet("Bearer tok", undefined, body);
    expect(assertMatchingServiceToken).toHaveBeenCalledWith("Bearer tok", undefined);
    expect(structure.upsertOutletFromSatellite).toHaveBeenCalledWith(body);
  });
});