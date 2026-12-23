jest.mock("@/lib/prisma", () => {
  const prisma = {
    clinicalEpisode: { findUnique: jest.fn() },
    programInstance: { findUnique: jest.fn() },
    procedureOrder: { findMany: jest.fn(), update: jest.fn(), create: jest.fn() },
    tenant: { findFirst: jest.fn() },
    patientContraindication: { findMany: jest.fn(), create: jest.fn(), update: jest.fn(), upsert: jest.fn() },
    procedureType: { findMany: jest.fn() },
    procedureDaySeriesMember: { findMany: jest.fn() },
    programTemplate: { findUnique: jest.fn() },
    programProcedureBalance: { findMany: jest.fn() },
    procedureTypePrice: { findMany: jest.fn() },
    resource: { findMany: jest.fn() },
    practitioner: { findMany: jest.fn() },
    physioSite: { findMany: jest.fn() },
    serviceCatalogCache: { findMany: jest.fn() },
    serviceDepartment: { findMany: jest.fn() },
    satelliteAuditLog: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation(async (fn: (tx: typeof prisma) => Promise<unknown>) => fn(prisma));
  return { prisma };
});
jest.mock("@/lib/satellite-audit", () => ({ recordClinicAudit: jest.fn() }));
jest.mock("@/domain/sanatorium/package-assign-seating-pass", () => ({
  placeConfirmedWithinSeatingBudget: jest.fn(async (ids: string[]) => ({
    placedIds: ids,
    failures: [],
    seatingContinued: false,
  })),
}));
jest.mock("@/domain/sanatorium/assign-line-guard", () => ({
  assertPackageAssignStart: jest.fn(async () => undefined),
}));
jest.mock("@/domain/sanatorium/package-assign.service", () => ({
  resolvePackageStart: jest.fn(async () => new Date("2026-12-23T06:00:00Z")),
  rememberedSaxlaStartHm: jest.fn(async () => null),
}));
jest.mock("@/domain/planning/clinic-day", () => {
  const actual = jest.requireActual<typeof import("@/domain/planning/clinic-day")>(
    "@/domain/planning/clinic-day",
  );
  return {
    ...actual,
    listClinicDays: jest.fn(async () => []),
  };
});
jest.mock("@/domain/settings/scheduling-settings", () => {
  const actual = jest.requireActual<typeof import("@/domain/settings/scheduling-settings")>(
    "@/domain/settings/scheduling-settings",
  );
  return {
    ...actual,
    getSchedulingSettings: jest.fn(async () => ({
      ...actual.SANATORIUM_DEFAULT_SETTINGS,
      dayStartHour: 9,
      dayEndHour: 17,
      closedWeekdays: [],
    })),
  };
});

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
  programTemplate: { findUnique: jest.Mock };
  programProcedureBalance: { findMany: jest.Mock };
  procedureTypePrice: { findMany: jest.Mock };
  resource: { findMany: jest.Mock };
  practitioner: { findMany: jest.Mock };
  physioSite: { findMany: jest.Mock };
  serviceCatalogCache: { findMany: jest.Mock };
};

describe("package assign v3 service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    db.procedureOrder.create.mockImplementation(async (args: { data: Record<string, unknown> }) => ({
      id: `created-${db.procedureOrder.create.mock.calls.length + 1}`,
      ...args.data,
    }));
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
    db.programTemplate.findUnique.mockResolvedValue(null);
    db.programProcedureBalance.findMany.mockResolvedValue([]);
    db.procedureTypePrice.findMany.mockResolvedValue([]);
    db.resource.findMany.mockResolvedValue([]);
    db.practitioner.findMany.mockResolvedValue([]);
    db.physioSite.findMany.mockResolvedValue([]);
    db.serviceCatalogCache.findMany.mockResolvedValue([]);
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

  it("shares bath rhythm across two series in one rhythmGroup", async () => {
    db.programInstance.findUnique.mockResolvedValue({
      startsOn: new Date("2026-12-14T00:00:00.000Z"),
      endsOn: new Date("2026-12-20T00:00:00.000Z"),
    });
    db.procedureType.findMany.mockResolvedValue([
      { code: "NAFTALAN", name: "Naftalan", blockCategory: "BATH", allowPaidSameDayRepeat: false },
      { code: "VANNA", name: "Vanna", blockCategory: "BATH", allowPaidSameDayRepeat: false },
    ]);
    db.procedureDaySeriesMember.findMany.mockResolvedValue([
      { procedureCode: "NAFTALAN", seriesId: "series-naftalan", series: { rhythmGroup: "NAFTALAN_BATH", fillsRestDays: false } },
      { procedureCode: "VANNA", seriesId: "series-vanna", series: { rhythmGroup: "naftalan_bath", fillsRestDays: false } },
    ]);
    db.procedureOrder.findMany.mockResolvedValue(
      ["2026-12-14", "2026-12-15", "2026-12-16"].map((ymd, index) => ({
        id: `bath-${index}`,
        procedureCode: "NAFTALAN",
        procedureName: "Naftalan",
        scheduledAt: new Date(`${ymd}T08:00:00.000Z`),
        resourceId: null,
        preferredPractitionerId: null,
        inPackage: true,
        paidAt: null,
        status: "SCHEDULED",
        checkedInAt: null,
        bodyPart: null,
      })),
    );
    const plan = await previewPackageAssignV3(
      "ep",
      { lanes: [{ procedureCode: "VANNA", autoTarget: 1, kind: "package" }] },
      new Date("2026-12-14T08:00:00.000Z"),
    );
    expect(plan.placed.map((row) => row.ymd)).toEqual(["2026-12-18"]);
    expect(db.procedureOrder.create).not.toHaveBeenCalled();
  });

  it("commit of a replacement does not create a contraindication row", async () => {
    db.procedureType.findMany.mockResolvedValue([
      { code: "NAFTALAN", name: "Naftalan", blockCategory: null, allowPaidSameDayRepeat: false },
    ]);
    await commitPackageAssignV3(
      "ep",
      { lanes: [{ procedureCode: "NAFTALAN", autoTarget: 1, kind: "package" }] },
      "user-1",
      new Date("2026-12-14T08:00:00.000Z"),
    );
    expect(db.patientContraindication.create).not.toHaveBeenCalled();
    expect(db.procedureOrder.create).toHaveBeenCalled();
    const data = db.procedureOrder.create.mock.calls[0][0].data;
    expect(data.procedureCode).toBe("NAFTALAN");
    expect(data).not.toHaveProperty("resourceId");
  });

  it("returns the org catalog, the block day cap, the price, and the clinic windows", async () => {
    db.programInstance.findUnique.mockResolvedValue({
      id: "inst",
      templateId: "tpl",
      startsOn: new Date("2026-12-14T00:00:00.000Z"),
      endsOn: new Date("2026-12-18T00:00:00.000Z"),
    });
    db.programTemplate.findUnique.mockResolvedValue({
      procedures: [
        {
          procedureCode: "PHYSIO_POOL",
          procedureName: "PHYSIO",
          kind: "PHYSIO",
          sortOrder: 1,
          procedureOrder: 1,
          showInProcedures: true,
          includedInPackage: true,
          fulfillment: "PROCEDURE_ORDER",
          blockQuotaMode: "FIXED",
          dailyDistinctCap: 3,
          dailyUseCap: null,
        },
      ],
      blockMembers: [{ blockCode: "PHYSIO_POOL", procedureCode: "DARSONVAL" }],
    });
    db.programProcedureBalance.findMany.mockResolvedValue([
      { procedureCode: "PHYSIO_POOL", quotaTotal: 12, quotaUsed: 9 },
    ]);
    db.procedureType.findMany.mockResolvedValue([
      { id: "t1", code: "DARSONVAL", name: "Darsonval", blockCategory: "PHYSIO", allowPaidSameDayRepeat: false, active: true },
      { id: "t2", code: "AMPLIPULSE", name: "Amplipulse", blockCategory: "PHYSIO", allowPaidSameDayRepeat: true, active: true },
    ]);
    db.procedureTypePrice.findMany.mockResolvedValue([
      { procedureTypeId: "t2", amount: 15, effectiveFrom: new Date("2026-01-01T00:00:00.000Z") },
    ]);
    db.serviceCatalogCache.findMany.mockResolvedValue([
      {
        code: "PHYSIO_POOL",
        description: "Physio block",
        descriptionAz: "Fizioterapiya bloku",
        descriptionRu: "Блок физио",
        descriptionEn: "Physio block",
        departmentCode: null,
      },
    ]);
    db.resource.findMany.mockResolvedValue([{ id: "cab-1", code: "C1", name: "Cabin 1" }]);
    db.tenant.findFirst.mockResolvedValue({
      closedWeekdays: [],
      paidPlacementMode: "AUTO",
      dayStartHour: 9,
      dayEndHour: 11,
      lunchStartHour: 13,
      lunchEndHour: 14,
      schedulingSlotMinutes: 60,
      defaultBathMode: "3",
      bathDayModesJson: null,
    });
    const plan = await previewPackageAssignV3("ep", {}, new Date("2026-12-14T08:00:00.000Z"), "ru");
    const where = db.procedureType.findMany.mock.calls.at(-1)?.[0].where;
    expect(where.organizationId).toBe("org");
    expect(where.code).toBeUndefined();
    expect(plan.catalog.map((row) => row.code).sort()).toEqual(["AMPLIPULSE", "DARSONVAL"]);
    const darsonval = plan.catalog.find((row) => row.code === "DARSONVAL");
    expect(darsonval?.dayCap).toBe(3);
    expect(darsonval?.inPackageMenu).toBe(true);
    expect(darsonval?.blockName).toBe("Блок физио");
    expect(darsonval?.blockCode).toBe("PHYSIO_POOL");
    const extra = plan.catalog.find((row) => row.code === "AMPLIPULSE");
    expect(extra?.inPackageMenu).toBe(false);
    expect(extra?.price).toBe(15);
    expect(extra?.blockName).toBe("Физиотерапия");
    expect(plan.windows).toEqual(["09:00", "10:00"]);
    expect(plan.quotas).toEqual([{ code: "PHYSIO_POOL", name: "Блок физио", used: 9, limit: 12 }]);
    expect(plan.cabins).toEqual([{ id: "cab-1", code: "C1", name: "Cabin 1" }]);
  });
});
