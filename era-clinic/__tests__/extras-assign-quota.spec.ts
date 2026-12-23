import { remainingPackageQuotaCode, prescribeExtras } from "@/domain/sanatorium/extras-assign.service";
import { PackageAssignError } from "@/domain/sanatorium/package-assign.service";

jest.mock("@/domain/sanatorium/entitlement-charge.service", () => ({
  resolveEntitlementCharge: jest.fn().mockResolvedValue({ amountNet: 25 }),
  applyPriceMissingFallback: (_charge: { amountNet: number }) => ({ amountNet: 25 }),
  DEFAULT_OVER_QUOTA_AZN: 10,
}));

jest.mock("@/domain/sanatorium/package-assign.service", () => {
  const actual = jest.requireActual<typeof import("@/domain/sanatorium/package-assign.service")>(
    "@/domain/sanatorium/package-assign.service",
  );
  return {
    ...actual,
    resolveMasseurId: jest.fn().mockResolvedValue(null),
    resolvePackageStart: jest.fn().mockResolvedValue(new Date("2026-11-02T11:00:00+04:00")),
  };
});

jest.mock("@/domain/sanatorium/package-assign-seating-pass", () => ({
  placeConfirmedWithinSeatingBudget: jest.fn(async (ids: string[]) => ({
    placedIds: ids,
    failures: [],
    seatingContinued: false,
  })),
}));

jest.mock("@/domain/sanatorium/package-assign-seating-budget", () => ({
  resolvePackageAssignSeatingBudgetMs: jest.fn().mockResolvedValue(60_000),
}));

jest.mock("@/domain/procedure/procedure-allocation.service", () => ({
  releaseProcedureOccupancy: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    programInstance: { findFirst: jest.fn() },
    programTemplateBlockMember: { findMany: jest.fn() },
    programTemplateProcedure: { findMany: jest.fn() },
    procedureOrder: {
      count: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    procedureOrderSite: { createMany: jest.fn(), deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
    clinicalEpisode: { findUnique: jest.fn() },
    practitioner: { findFirst: jest.fn() },
    episodeCareDoctor: { findMany: jest.fn() },
    procedureType: { findMany: jest.fn() },
    serviceCatalogCache: { findMany: jest.fn(), findFirst: jest.fn() },
    patientContraindication: { findMany: jest.fn().mockResolvedValue([]) },
    physioSite: { findMany: jest.fn().mockResolvedValue([]) },
    physioListItem: { findFirst: jest.fn().mockResolvedValue(null) },
    labOrderItem: { count: jest.fn().mockResolvedValue(0) },
    visitServiceLine: { count: jest.fn().mockResolvedValue(0) },
    satelliteAuditLog: { findMany: jest.fn().mockResolvedValue([]) },
  },
}));

jest.mock("@/domain/settings/scheduling-settings", () => ({
  getSchedulingSettings: jest.fn().mockResolvedValue({ defaultBathMode: "3" }),
  defaultBathModeFromSettings: () => "3",
}));

jest.mock("@/lib/request-organization", () => ({
  requestOrganizationId: () => "org-1",
}));

jest.mock("@/domain/settings/settings.service", () => ({
  getClinicSettings: jest.fn().mockResolvedValue({ extraProcedureRoute: "HOLD_UNTIL_PAY" }),
}));

jest.mock("@/domain/sanatorium/lane-gates", () => ({
  procedureLaneDenial: jest.fn().mockResolvedValue(null),
}));

jest.mock("@/domain/sanatorium/episode-care-team.service", () => ({
  countEpisodeCareDoctors: jest.fn().mockResolvedValue(1),
  resolveEpisodePrescriberId: jest.fn().mockResolvedValue("prac-doc-1"),
}));

jest.mock("@/domain/procedure/procedure-sex-gate", () => ({
  procedureFitsGuestSex: jest.fn().mockResolvedValue(true),
}));

jest.mock("@/domain/sanatorium/stay-seat-cap", () => ({
  countRemainingOpenSeatDays: jest.fn().mockResolvedValue({
    remainingSeatDays: 14,
    horizonStartYmd: "2026-11-24",
    horizonEndYmd: "2026-12-05",
    checkoutYmd: "2026-12-06",
  }),
  countRemainingStayWorkingDays: jest.fn().mockResolvedValue(14),
  remainingUnifiedStayQty: jest.fn().mockResolvedValue(14),
}));

import { remainingUnifiedStayQty } from "@/domain/sanatorium/stay-seat-cap";
import { prisma } from "@/lib/prisma";

const mockRemainingUnified = remainingUnifiedStayQty as jest.Mock;

const mocked = prisma as unknown as {
  programInstance: { findFirst: jest.Mock };
  programTemplateBlockMember: { findMany: jest.Mock };
  programTemplateProcedure: { findMany: jest.Mock };
  procedureOrder: { count: jest.Mock; create: jest.Mock; findMany: jest.Mock };
  clinicalEpisode: { findUnique: jest.Mock };
  practitioner: { findFirst: jest.Mock };
  episodeCareDoctor: { findMany: jest.Mock };
  procedureType: { findMany: jest.Mock };
};

function stubEpisodeMocks() {
  mocked.clinicalEpisode.findUnique.mockResolvedValue({
    id: "ep-1",
    status: "OPEN",
    patientRefId: "pat-1",
    patientRef: { sex: "FEMALE" },
    patientOrigin: "IN_HOUSE",
    reservationId: "res-1",
    programInstance: null,
  });
  mocked.practitioner.findFirst.mockResolvedValue(null);
  mocked.episodeCareDoctor.findMany.mockResolvedValue([{ practitionerId: "doc-1" }]);
  mocked.procedureType.findMany.mockResolvedValue([
    { id: "pt-1", code: "SVC-MASSAGE", name: "Massage", durationMin: 30, openAttendance: false, bodyPart: null },
  ]);
  // purgeAbandonedExtraProposals before create/seat
  mocked.procedureOrder.findMany.mockResolvedValue([]);
}

describe("remainingPackageQuotaCode", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mocked.programTemplateBlockMember.findMany.mockResolvedValue([]);
    mocked.programTemplateProcedure.findMany.mockResolvedValue([]);
    mocked.procedureOrder.findMany.mockResolvedValue([]);
  });

  it("returns code when quota remaining > 0", async () => {
    mocked.programInstance.findFirst.mockResolvedValue({
      templateId: "tpl-1",
      procedureLines: [{ procedureCode: "SVC-MASSAGE", quotaTotal: 5 }],
    });
    mocked.procedureOrder.count.mockResolvedValue(2);
    const code = await remainingPackageQuotaCode("ep-1", "SVC-MASSAGE");
    expect(code).toBe("SVC-MASSAGE");
  });

  it("counts a shared block even when the SKU has no own line", async () => {
    mocked.programInstance.findFirst.mockResolvedValue({
      id: "inst-1",
      templateId: "tpl-1",
      entitlementSnapshot: null,
      procedureLines: [{ procedureCode: "PHYSIO_POOL", quotaTotal: 11 }],
    });
    mocked.programTemplateBlockMember.findMany.mockResolvedValue([
      { blockCode: "PHYSIO_POOL", procedureCode: "SOLLYUKS" },
    ]);
    mocked.procedureOrder.count.mockResolvedValue(9);
    const code = await remainingPackageQuotaCode("ep-1", "SOLLYUKS");
    expect(code).toBe("PHYSIO_POOL");
    expect(mocked.procedureOrder.count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          clinicalEpisodeId: "ep-1",
          inPackage: true,
          AND: expect.arrayContaining([
            expect.objectContaining({
              OR: expect.arrayContaining([
                expect.objectContaining({
                  schedulingMode: "FIXED",
                  status: { in: ["SCHEDULED", "CHECKED_IN", "COMPLETED", "NO_SHOW"] },
                }),
              ]),
            }),
          ]),
        }),
      }),
    );
  });

  it("uses the pinned snapshot and ignores a live template member", async () => {
    mocked.programInstance.findFirst.mockResolvedValue({
      id: "inst-1",
      templateId: "tpl-1",
      entitlementSnapshot: {
        version: 1,
        templateId: "tpl-1",
        code: "PKG",
        procedures: [],
        knots: [],
        members: [],
      },
      procedureLines: [{ procedureCode: "LIVE_ONLY", quotaTotal: 4 }],
    });
    mocked.programTemplateBlockMember.findMany.mockResolvedValue([
      { blockCode: "LIVE_ONLY", procedureCode: "SOLLYUKS" },
    ]);
    mocked.procedureOrder.count.mockResolvedValue(0);
    const code = await remainingPackageQuotaCode("ep-1", "SOLLYUKS");
    expect(code).toBeNull();
    expect(mocked.programTemplateBlockMember.findMany).not.toHaveBeenCalled();
  });

  it("counts a pinned hidden block from entitlementSnapshot", async () => {
    mocked.programInstance.findFirst.mockResolvedValue({
      id: "inst-1",
      templateId: "tpl-1",
      entitlementSnapshot: {
        version: 1,
        templateId: "tpl-1",
        code: "PKG",
        procedures: [
          {
            procedureCode: "HIDDEN",
            procedureName: "Hidden",
            quotaTotal: 4,
            assignMode: "MANUAL",
            fulfillment: "PROCEDURE_ORDER",
            fulfillmentExplicit: true,
            quotaBasis: "PER_STAY",
            requiresDoctor: false,
          },
        ],
        knots: [],
        members: [{ blockCode: "HIDDEN", procedureCode: "SOLLYUKS" }],
      },
      procedureLines: [{ procedureCode: "HIDDEN", quotaTotal: 4 }],
    });
    mocked.procedureOrder.count.mockResolvedValue(1);
    const code = await remainingPackageQuotaCode("ep-1", "SOLLYUKS");
    expect(code).toBe("HIDDEN");
    expect(mocked.programTemplateBlockMember.findMany).not.toHaveBeenCalled();
  });

  it("counts XFER-{from}--{sku} before a paid extra", async () => {
    mocked.programInstance.findFirst.mockResolvedValue({
      id: "inst-1",
      templateId: "tpl-1",
      entitlementSnapshot: null,
      procedureLines: [
        { procedureCode: "SVC-BATH", quotaTotal: 8 },
        { procedureCode: "XFER-SVC-BATH--SVC-MASSAGE", quotaTotal: 3 },
      ],
    });
    mocked.procedureOrder.count.mockResolvedValue(1);
    const code = await remainingPackageQuotaCode("ep-1", "SVC-MASSAGE");
    expect(code).toBe("XFER-SVC-BATH--SVC-MASSAGE");
  });

  it("does not treat OPEN SCHEDULED seats on an XFER line as free", async () => {
    mocked.programInstance.findFirst.mockResolvedValue({
      id: "inst-1",
      templateId: "tpl-1",
      entitlementSnapshot: null,
      procedureLines: [{ procedureCode: "XFER-SVC-BATH--SVC-MASSAGE", quotaTotal: 2 }],
    });
    mocked.procedureOrder.count.mockResolvedValue(0);
    mocked.procedureOrder.findMany.mockResolvedValue([
      { status: "SCHEDULED" },
      { status: "SCHEDULED" },
    ]);
    const code = await remainingPackageQuotaCode("ep-1", "SVC-MASSAGE");
    expect(code).toBeNull();
  });

  it("returns null when quota is fully used (rem=0)", async () => {
    mocked.programInstance.findFirst.mockResolvedValue({
      templateId: "tpl-1",
      procedureLines: [{ procedureCode: "SVC-MASSAGE", quotaTotal: 5 }],
    });
    mocked.procedureOrder.count.mockResolvedValue(5);
    const code = await remainingPackageQuotaCode("ep-1", "SVC-MASSAGE");
    expect(code).toBeNull();
  });
});

describe("prescribeExtras package-first gate", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mocked.programTemplateBlockMember.findMany.mockResolvedValue([]);
    mocked.programTemplateProcedure.findMany.mockResolvedValue([]);
    stubEpisodeMocks();
  });

  it("throws QUOTA_REMAINING when package quota remains", async () => {
    mocked.programInstance.findFirst.mockResolvedValue({
      templateId: "tpl-1",
      procedureLines: [{ procedureCode: "SVC-MASSAGE", quotaTotal: 3 }],
    });
    mocked.procedureOrder.count.mockResolvedValue(1);
    await expect(
      prescribeExtras("ep-1", [{ procedureCode: "SVC-MASSAGE", qty: 1 }]),
    ).rejects.toMatchObject({
      code: "QUOTA_REMAINING",
      message: "Use package remaining before a paid extra",
      quota: [
        {
          procedureCode: "SVC-MASSAGE",
          procedureName: "Massage",
          quotaCode: "SVC-MASSAGE",
          remaining: 2,
          quotaTotal: 3,
        },
      ],
    });
    expect(mocked.procedureOrder.create).not.toHaveBeenCalled();
  });

  it("allows a paid extra when OPEN SCHEDULED seats fill the pool", async () => {
    mocked.programInstance.findFirst.mockResolvedValue({
      id: "inst-1",
      templateId: "tpl-1",
      entitlementSnapshot: null,
      procedureLines: [{ procedureCode: "SVC-MASSAGE", quotaTotal: 72 }],
    });
    mocked.procedureType.findMany.mockResolvedValue([
      {
        id: "pt-1",
        code: "SVC-MASSAGE",
        name: "Massage",
        durationMin: 30,
        openAttendance: true,
        bodyPart: null,
      },
    ]);
    mocked.procedureOrder.count.mockResolvedValue(0);
    mocked.procedureOrder.findMany.mockImplementation(async (args: { where?: { inPackage?: boolean } }) => {
      if (args?.where?.inPackage === true) {
        return Array.from({ length: 72 }, () => ({ status: "SCHEDULED" }));
      }
      return [];
    });
    mocked.procedureOrder.create.mockResolvedValue({ id: "ord-new", schedulingMode: "OPEN" });
    await expect(
      prescribeExtras("ep-1", [{ procedureCode: "SVC-MASSAGE", qty: 1 }]),
    ).resolves.toBeDefined();
    expect(mocked.procedureOrder.create).toHaveBeenCalled();
  });

  it("QUOTA_REMAINING names the procedure when OPEN seats leave a real remainder", async () => {
    mocked.programInstance.findFirst.mockResolvedValue({
      id: "inst-1",
      templateId: "tpl-1",
      entitlementSnapshot: null,
      procedureLines: [{ procedureCode: "SVC-MASSAGE", quotaTotal: 72 }],
    });
    mocked.procedureOrder.count.mockResolvedValue(0);
    mocked.procedureOrder.findMany.mockImplementation(async (args: { where?: { inPackage?: boolean } }) => {
      if (args?.where?.inPackage === true) {
        return Array.from({ length: 70 }, () => ({ status: "SCHEDULED" }));
      }
      return [];
    });
    await expect(
      prescribeExtras("ep-1", [{ procedureCode: "SVC-MASSAGE", qty: 1 }]),
    ).rejects.toMatchObject({
      code: "QUOTA_REMAINING",
      quota: [
        {
          procedureCode: "SVC-MASSAGE",
          procedureName: "Massage",
          quotaCode: "SVC-MASSAGE",
          remaining: 2,
          quotaTotal: 72,
        },
      ],
    });
    expect(mocked.procedureOrder.create).not.toHaveBeenCalled();
  });

  it("does not throw QUOTA_REMAINING when rem=0", async () => {
    mocked.programInstance.findFirst.mockResolvedValue({
      templateId: "tpl-1",
      procedureLines: [{ procedureCode: "SVC-MASSAGE", quotaTotal: 2 }],
    });
    mocked.procedureOrder.count.mockResolvedValue(2);
    mocked.procedureOrder.create.mockResolvedValue({ id: "ord-new", schedulingMode: "FIXED" });
    mocked.procedureOrder.findMany.mockResolvedValue([]);
    await expect(
      prescribeExtras("ep-1", [{ procedureCode: "SVC-MASSAGE", qty: 1 }]),
    ).resolves.toBeDefined();
  });

  it("names every procedure that still has package quota", async () => {
    mocked.programInstance.findFirst.mockResolvedValue({
      templateId: "tpl-1",
      procedureLines: [
        { procedureCode: "SVC-MASSAGE", quotaTotal: 3 },
        { procedureCode: "SOLLYUKS", quotaTotal: 4 },
      ],
    });
    mocked.procedureOrder.count.mockResolvedValue(0);
    mocked.procedureType.findMany.mockResolvedValue([
      { id: "pt-1", code: "SVC-MASSAGE", name: "Massage", durationMin: 30, openAttendance: false, bodyPart: null },
      { id: "pt-2", code: "SOLLYUKS", name: "Sollyuks", durationMin: 20, openAttendance: false, bodyPart: null },
    ]);
    await expect(
      prescribeExtras("ep-1", [
        { procedureCode: "SVC-MASSAGE", qty: 1 },
        { procedureCode: "SOLLYUKS", qty: 2 },
      ]),
    ).rejects.toMatchObject({
      code: "QUOTA_REMAINING",
      quota: [
        expect.objectContaining({
          procedureCode: "SVC-MASSAGE",
          procedureName: "Massage",
          remaining: 3,
          quotaTotal: 3,
        }),
        expect.objectContaining({
          procedureCode: "SOLLYUKS",
          procedureName: "Sollyuks",
          remaining: 4,
          quotaTotal: 4,
        }),
      ],
    });
    expect(mocked.procedureOrder.create).not.toHaveBeenCalled();
  });

  it("STAY_QTY_EXCEEDED when same-code lines in one request exceed remaining room", async () => {
    mocked.programInstance.findFirst.mockResolvedValue({
      templateId: "tpl-1",
      procedureLines: [{ procedureCode: "SVC-MASSAGE", quotaTotal: 2 }],
    });
    mocked.procedureOrder.count.mockResolvedValue(2);
    mockRemainingUnified.mockResolvedValue(3);
    mocked.procedureOrder.create.mockResolvedValue({ id: "ord-new", schedulingMode: "FIXED" });
    mocked.procedureOrder.findMany.mockResolvedValue([]);
    await expect(
      prescribeExtras("ep-1", [
        { procedureCode: "SVC-MASSAGE", qty: 2 },
        { procedureCode: "SVC-MASSAGE", qty: 2 },
      ]),
    ).rejects.toMatchObject({ code: "STAY_QTY_EXCEEDED" });
    expect(mocked.procedureOrder.create).not.toHaveBeenCalled();
  });
});