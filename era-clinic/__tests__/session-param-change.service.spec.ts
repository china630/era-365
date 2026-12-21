jest.mock("@/lib/prisma", () => {
  const prisma = {
    procedureOrder: { findFirst: jest.fn(), findMany: jest.fn(), update: jest.fn() },
    procedureType: { findMany: jest.fn() },
    procedureOrderSite: { deleteMany: jest.fn(), createMany: jest.fn() },
    patientContraindication: {
      create: jest.fn(),
      update: jest.fn(),
      upsert: jest.fn(),
      delete: jest.fn(),
      createMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation(async (fn: (tx: typeof prisma) => Promise<unknown>) => fn(prisma));
  return { prisma };
});

jest.mock("@/lib/satellite-audit", () => ({ recordClinicAudit: jest.fn() }));

jest.mock("@/domain/sanatorium/assign-line-guard", () => {
  class AssignLineGuardError extends Error {
    code: string;
    status: number;
    constructor(message: string, code: string, status = 400) {
      super(message);
      this.code = code;
      this.status = status;
    }
  }
  return {
    AssignLineGuardError,
    applyAssignLineGuards: jest.fn(),
  };
});

import { prisma } from "@/lib/prisma";
import { applyAssignLineGuards, AssignLineGuardError } from "@/domain/sanatorium/assign-line-guard";
import { changeSessionParams } from "@/domain/sanatorium/session-param-change.service";

const db = prisma as unknown as {
  procedureOrder: { findFirst: jest.Mock; findMany: jest.Mock; update: jest.Mock };
  procedureType: { findMany: jest.Mock };
  procedureOrderSite: { deleteMany: jest.Mock; createMany: jest.Mock };
  patientContraindication: { create: jest.Mock; upsert: jest.Mock };
};

const order = {
  id: "o1",
  organizationId: "org",
  clinicalEpisodeId: "ep",
  procedureCode: "PHY-1",
  procedureName: "Physio",
  status: "SCHEDULED",
  scheduledAt: new Date("2027-01-04T09:00:00.000Z"),
  checkedInAt: null,
  completedAt: null,
  inPackage: true,
  bodyPart: "BACK",
  siteApplyMode: null,
  physioFields: { dayBlock: "3" },
  note: null,
  resourceId: "cabin-1",
  sites: [{ siteId: "s1", sortOrder: 0 }],
};

describe("changeSessionParams", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    db.procedureOrder.findFirst.mockResolvedValue(order);
    db.procedureOrder.findMany.mockResolvedValue([order]);
    db.procedureType.findMany.mockResolvedValue([{ code: "PHY-1", blockCategory: "PHYSIO" }]);
    db.procedureOrder.update.mockResolvedValue(order);
    db.procedureOrderSite.deleteMany.mockResolvedValue({ count: 1 });
    db.procedureOrderSite.createMany.mockResolvedValue({ count: 1 });
  });

  it("checks the new zone and writes no contraindication when the zone is blocked", async () => {
    (applyAssignLineGuards as jest.Mock).mockRejectedValue(
      new AssignLineGuardError("Contraindicated: LEG_LEFT", "CONTRAINDICATED", 409),
    );
    await expect(
      changeSessionParams("ep", {
        orderId: "o1",
        scope: "this",
        reason: "zone hurts",
        regime: { siteIds: ["leg"] },
        actorUserId: "user-1",
      }),
    ).rejects.toMatchObject({
      code: "CONTRAINDICATED",
      procedureCode: "PHY-1",
      field: "CONTRAINDICATED",
    });
    expect(applyAssignLineGuards).toHaveBeenCalledWith(
      "ep",
      [expect.objectContaining({ siteIds: ["leg"], procedureCode: "PHY-1" })],
      undefined,
    );
    expect(db.procedureOrder.update).not.toHaveBeenCalled();
    expect(db.patientContraindication.create).not.toHaveBeenCalled();
  });

  it("updates parameters in place and does not move the seat", async () => {
    (applyAssignLineGuards as jest.Mock).mockImplementation(
      async (_episode: string, lines: Array<Record<string, unknown>>) => {
        lines[0].bodyPart = "ARM_LEFT";
        lines[0].siteApplyMode = null;
        lines[0].siteIds = ["s2"];
        lines[0].physioFields = { dayBlock: "3" };
      },
    );
    const result = await changeSessionParams("ep", {
      orderId: "o1",
      scope: "fromDay",
      reason: "from this day",
      regime: { siteIds: ["s2"] },
      actorUserId: "user-1",
    });
    expect(result.changed).toHaveLength(1);
    expect(result.keptOld).toEqual([]);
    const data = db.procedureOrder.update.mock.calls[0][0].data;
    expect(data.bodyPart).toBe("ARM_LEFT");
    expect(data).not.toHaveProperty("scheduledAt");
    expect(data).not.toHaveProperty("resourceId");
    expect(db.patientContraindication.create).not.toHaveBeenCalled();
    expect(db.patientContraindication.upsert).not.toHaveBeenCalled();
  });
});
