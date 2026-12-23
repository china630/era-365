/**
 * Standalone extras prescribe must pass remembered courseSearchHm into seating scan.
 */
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
    rememberedSaxlaStartHm: jest.fn().mockResolvedValue({ hour: 14, minute: 30 }),
  };
});

const placeWithinBudget = jest.fn(async (ids: string[]) => ({
  placedIds: ids,
  failures: [],
  seatingContinued: false,
}));

jest.mock("@/domain/sanatorium/package-assign-seating-pass", () => ({
  placeConfirmedWithinSeatingBudget: (...args: unknown[]) => placeWithinBudget(...args),
}));

jest.mock("@/domain/sanatorium/package-assign-seating-budget", () => ({
  resolvePackageAssignSeatingBudgetMs: jest.fn().mockResolvedValue(60_000),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    programInstance: { findFirst: jest.fn() },
    programTemplateBlockMember: { findMany: jest.fn() },
    procedureOrder: {
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    procedureOrderSite: { createMany: jest.fn(), deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
    clinicalEpisode: { findUnique: jest.fn() },
    episodeCareDoctor: { findMany: jest.fn() },
    procedureType: { findMany: jest.fn() },
    serviceCatalogCache: { findMany: jest.fn(), findFirst: jest.fn() },
    patientContraindication: { findMany: jest.fn().mockResolvedValue([]) },
    physioSite: { findMany: jest.fn().mockResolvedValue([]) },
    physioListItem: { findFirst: jest.fn().mockResolvedValue(null) },
    labOrderItem: { count: jest.fn().mockResolvedValue(0) },
    visitServiceLine: { count: jest.fn().mockResolvedValue(0) },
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
  getClinicSettings: jest.fn().mockResolvedValue({ extraProcedureRoute: "PLAN_BEFORE_PAY" }),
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
  remainingUnifiedStayQty: jest.fn().mockResolvedValue(14),
}));

jest.mock("@/domain/procedure/procedure-allocation.service", () => ({
  releaseProcedureOccupancy: jest.fn().mockResolvedValue(undefined),
}));

import { prescribeExtras } from "@/domain/sanatorium/extras-assign.service";
import { prisma } from "@/lib/prisma";

const mocked = prisma as unknown as {
  programTemplateBlockMember: { findMany: jest.Mock };
  programInstance: { findFirst: jest.Mock };
  procedureOrder: { create: jest.Mock; findMany: jest.Mock };
  clinicalEpisode: { findUnique: jest.Mock };
  episodeCareDoctor: { findMany: jest.Mock };
  procedureType: { findMany: jest.Mock };
};

describe("prescribeExtras courseSearchHm", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mocked.programTemplateBlockMember.findMany.mockResolvedValue([]);
    mocked.programInstance.findFirst.mockResolvedValue(null);
    mocked.clinicalEpisode.findUnique.mockResolvedValue({
      id: "ep-1",
      status: "OPEN",
      patientRefId: "pat-1",
      patientRef: { sex: "FEMALE" },
      patientOrigin: "IN_HOUSE",
      reservationId: "res-1",
      programInstance: { endsOn: new Date("2026-12-06T00:00:00Z") },
      plannedEndsOn: null,
    });
    mocked.episodeCareDoctor.findMany.mockResolvedValue([{ practitionerId: "doc-1" }]);
    mocked.procedureType.findMany.mockResolvedValue([
      {
        id: "pt-1",
        code: "SVC-MASSAGE",
        name: "Massage",
        durationMin: 30,
        openAttendance: false,
        bodyPart: null,
      },
    ]);
    mocked.procedureOrder.create.mockImplementation(async (args: { data: { id?: string } }) => ({
      id: "ord-new",
      ...args.data,
    }));
    mocked.procedureOrder.findMany.mockResolvedValue([
      { id: "ord-new", schedulingMode: "FIXED" },
    ]);
    placeWithinBudget.mockResolvedValue({
      placedIds: ["ord-new"],
      failures: [],
      seatingContinued: false,
    });
  });

  it("passes courseSearchHm on the cabin bag when seating standalone extras", async () => {
    await prescribeExtras("ep-1", [{ procedureCode: "SVC-MASSAGE", qty: 1 }]);

    expect(placeWithinBudget).toHaveBeenCalled();
    const opts = placeWithinBudget.mock.calls[0][1] as { cabinBag?: { courseSearchHm?: unknown } };
    expect(opts.cabinBag?.courseSearchHm).toEqual({ hour: 14, minute: 30 });
  });
});