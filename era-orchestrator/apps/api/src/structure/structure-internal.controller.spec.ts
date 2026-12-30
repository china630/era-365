import { StructureInternalController } from "./structure-internal.controller";
import { StructureService } from "./structure.service";

describe("StructureInternalController", () => {
  const structure = {
    upsertOutletFromSatellite: jest.fn(),
    backfillFnbCommercialOutlets: jest.fn(),
  };
  let controller: StructureInternalController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new StructureInternalController(
      structure as unknown as StructureService,
    );
  });

  it("delegates upsert to StructureService", async () => {
    const body = {
      organizationId: "org",
      satelliteKey: "fnb",
      code: "FNB-X",
      name: "X",
    };
    structure.upsertOutletFromSatellite.mockResolvedValue({ id: "1" });
    await controller.upsertOutlet(body);
    expect(structure.upsertOutletFromSatellite).toHaveBeenCalledWith(body);
  });

  it("delegates sync-fnb to StructureService", async () => {
    structure.backfillFnbCommercialOutlets.mockResolvedValue({ ok: true });
    await controller.syncFnbOutlets({ organizationId: "org-1" });
    expect(structure.backfillFnbCommercialOutlets).toHaveBeenCalledWith("org-1");
  });
});