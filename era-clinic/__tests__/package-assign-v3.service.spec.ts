jest.mock("@/lib/prisma", () => {
  const prisma = {
    clinicalEpisode: { findUnique: jest.fn() },
    programInstance: { findUnique: jest.fn() },
    procedureOrder: { findMany: jest.fn(), update: jest.fn(), create: jest.fn() },
    tenant: { findFirst: jest.fn() },
    patientContraindication: { findMany: jest.fn(), create: jest.fn(), update: jest.fn(), upsert: jest.fn() },
    procedureType: { findMany: jest.fn() },
    procedureDaySeriesMember: { findMany: jest.fn() },
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation(async (fn: (tx: typeof prisma) => Promise<unknown>) => fn(prisma));
  return { prisma };
});
jest.mock("@/lib/satellite-audit", () => ({ recordClinicAudit: jest.fn() }));

import { prisma } from "@/lib/prisma";
import { commitPackageAssignV3, previewPackageAssignV3 } from "@/domain/sanatorium/package-assign-v3.service";

const db = prisma as unknown as {
  clinicalEpisode: { findUnique: jest.Mock };
  programInstance: { findUnique: jest.Mock };
  procedureOrder: { findMany: jest.Mock; update: jest.Mock; create: jest.Mock };
  tenant: { findFirst: jest.Mock };
  patientContraindication: { findMany: jest.Mock; create: jest.Mock };
  procedureType: { findMany: jest.Mock };
  procedureDaySeriesMember: { findMany: jest.Mock };
};

describe("package assign v3 service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    db.clinicalEpisode.findUnique.mockResolvedValue({
      id: "ep",
      organizationId: "org",
      patientRefId: "pat",
    });
    db.programInstance.findUnique.mockResolvedValue({
      startsOn: new Date("2026-12-14T00:00:00.000Z"),
      endsOn: new Date("2026-12-18T00:00:00.000Z"),
    });
    db.procedureOrder.findMany.mockResolvedValue([]);
    db.tenant.findFirst.mockResolvedValue({ closedWeekdays: [], paidPlacementMode: "AUTO" });
    db.patientContraindication.findMany.mockResolvedValue([{ bodyPart: "FULL_BODY" }]);
    db.procedureType.findMany.mockResolvedValue([
      {
        code: "NAFTALAN",
        name: "Naftalan",
        blockCategory: "BATH",
        allowPaidSameDayRepeat: false,
      },
    ]);
    db.procedureDaySeriesMember.findMany.mockResolvedValue([]);
  });

  it("preview reads contraindications and writes nothing", async () => {
    const plan = await previewPackageAssignV3("ep", {
      lanes: [{ procedureCode: "NAFTALAN", autoTarget: 1, kind: "package" }],
    });
    expect(plan.placed.length + plan.misses.length).toBeGreaterThan(0);
    expect(db.procedureOrder.create).not.toHaveBeenCalled();
    expect(db.procedureOrder.update).not.toHaveBeenCalled();
    expect(db.patientContraindication.create).not.toHaveBeenCalled();
  });

  it("commit of a replacement does not create a contraindication row", async () => {
    db.procedureType.findMany.mockResolvedValue([
      { code: "NAFTALAN", name: "Naftalan", blockCategory: null, allowPaidSameDayRepeat: false },
    ]);
    await commitPackageAssignV3(
      "ep",
      { lanes: [{ procedureCode: "NAFTALAN", autoTarget: 1, kind: "package" }] },
      "user-1",
    );
    expect(db.patientContraindication.create).not.toHaveBeenCalled();
    expect(db.procedureOrder.create).toHaveBeenCalled();
    const data = db.procedureOrder.create.mock.calls[0][0].data;
    expect(data.procedureCode).toBe("NAFTALAN");
    expect(data).not.toHaveProperty("resourceId");
  });
});
