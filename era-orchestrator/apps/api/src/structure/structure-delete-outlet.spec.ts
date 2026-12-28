import { NotFoundException } from "@nestjs/common";
import { CommercialOutletStatus } from "@era365/database";
import { StructureService } from "./structure.service";
import { SATELLITE_KEY_FNB } from "../satellite-events/satellite-endpoint-registry.service";

describe("StructureService.deleteOutlet", () => {
  const orgId = "00000000-0000-4000-8000-000000000001";
  const userId = "00000000-0000-4000-8000-0000000000u1";
  const outletId = "00000000-0000-4000-8000-0000000000o1";

  const fnbOutletMaterialize = {
    fireAndForget: jest.fn(),
    materializeOutlets: jest.fn(),
    materializeOutlet: jest.fn(),
  };

  beforeEach(() => {
    fnbOutletMaterialize.fireAndForget.mockClear();
    fnbOutletMaterialize.materializeOutlets.mockClear();
    fnbOutletMaterialize.materializeOutlet.mockClear();
  });

  it("deactivates F&B ops row when CP commercial outlet is deleted", async () => {
    const row = {
      id: outletId,
      organizationId: orgId,
      satelliteKey: SATELLITE_KEY_FNB,
      code: "FNB-DISKO",
      name: "Disko",
      status: CommercialOutletStatus.ACTIVE,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const deleteFn = jest.fn().mockResolvedValue(row);
    const prisma = {
      commercialOutlet: {
        findFirst: jest.fn().mockResolvedValue(row),
        delete: deleteFn,
      },
    };
    const access = { assertOwnerForBilling: jest.fn().mockResolvedValue(undefined) };
    const svc = new StructureService(
      prisma as never,
      access as never,
      { get: jest.fn() } as never,
      fnbOutletMaterialize as never,
    );

    const result = await svc.deleteOutlet(userId, orgId, outletId);

    expect(result).toEqual({ deleted: true, id: outletId });
    expect(fnbOutletMaterialize.fireAndForget).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "FNB-DISKO",
        status: CommercialOutletStatus.SUSPENDED,
      }),
    );
    expect(deleteFn).toHaveBeenCalledWith({ where: { id: outletId } });
  });

  it("does not materialize when outlet is missing", async () => {
    const prisma = {
      commercialOutlet: {
        findFirst: jest.fn().mockResolvedValue(null),
        delete: jest.fn(),
      },
    };
    const access = { assertOwnerForBilling: jest.fn().mockResolvedValue(undefined) };
    const svc = new StructureService(
      prisma as never,
      access as never,
      { get: jest.fn() } as never,
      fnbOutletMaterialize as never,
    );

    await expect(svc.deleteOutlet(userId, orgId, outletId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(fnbOutletMaterialize.fireAndForget).not.toHaveBeenCalled();
  });
});