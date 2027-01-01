/**
 * Paid extra that cannot seat before checkout (cabin_busy / patient_rest) must
 * await checkout-morning ask — same as no_slot horizon misses.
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
    resolvePackageStart: jest.fn().mockResolvedValue(new Date("2027-01-01T05:00:00+04:00")),
  };
});

const placeConfirmed = jest.fn();
jest.mock("@/lib/treatment-planner.service", () => ({
  placeConfirmedProcedures: (...args: unknown[]) => placeConfirmed(...args),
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
    procedureOrder: {
      count: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
      delete: jest.fn(),
      update: jest.fn(),
    },
    procedureOrderSite: { createMany: jest.fn(), deleteMany: jest.fn() },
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

jest.mock("@/lib/satellite-audit", () => ({
  recordClinicAudit: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/lib/baku-day", () => {
  const actual = jest.requireActual<typeof import("@/lib/baku-day")>("@/lib/baku-day");
  return {
    ...actual,
    todayBakuYmd: () => "2027-01-02",
  };
});

jest.mock("@/domain/planning/clinic-day", () => ({
  listClinicDays: jest.fn().mockResolvedValue([{ ymd: "2027-01-02", working: true }]),
}));

import {
  prescribeExtras,
  placeHeldExtrasOnCheckoutMorning,
  releaseHeldExtras,
} from "@/domain/sanatorium/extras-assign.service";
import { prisma } from "@/lib/prisma";
import { listClinicDays } from "@/domain/planning/clinic-day";

const mocked = prisma as unknown as {
  programTemplateBlockMember: { findMany: jest.Mock };
  programInstance: { findFirst: jest.Mock };
  procedureOrder: {
    create: jest.Mock;
    findMany: jest.Mock;
    updateMany: jest.Mock;
    deleteMany: jest.Mock;
  };
  clinicalEpisode: { findUnique: jest.Mock };
  episodeCareDoctor: { findMany: jest.Mock };
  procedureType: { findMany: jest.Mock };
};

const CHECKOUT_ENDS = new Date("2027-01-02T08:00:00.000Z");

function mockEpisode() {
  mocked.clinicalEpisode.findUnique.mockResolvedValue({
    id: "ep-hamide",
    status: "OPEN",
    patientRefId: "pat-1",
    patientRef: { sex: "FEMALE" },
    patientOrigin: "IN_HOUSE",
    reservationId: "res-701",
    programInstance: { endsOn: CHECKOUT_ENDS },
    plannedEndsOn: null,
  });
}

function mockProcedureType() {
  mocked.procedureType.findMany.mockResolvedValue([
    {
      id: "pt-limf",
      code: "SVC-LIMFODRENAJ",
      name: "Limfodrenaj",
      durationMin: 30,
      openAttendance: false,
      bodyPart: null,
    },
  ]);
}

describe("extras checkout-morning hold (prod Həmidə class)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mocked.programTemplateBlockMember.findMany.mockResolvedValue([]);
    mocked.programInstance.findFirst.mockResolvedValue(null);
    mocked.episodeCareDoctor.findMany.mockResolvedValue([{ practitionerId: "doc-1" }]);
    mockEpisode();
    mockProcedureType();
    mocked.procedureOrder.create.mockResolvedValue({ id: "ord-limf-1", schedulingMode: "FIXED" });
    mocked.procedureOrder.updateMany.mockResolvedValue({ count: 1 });
    mocked.procedureOrder.deleteMany.mockResolvedValue({ count: 0 });
  });

  it.each(["patient_rest", "cabin_busy", "staff_busy"] as const)(
    "prescribe keeps PROPOSED with await_checkout_morning on %s before checkout day",
    async (reason) => {
      mocked.procedureOrder.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: "ord-limf-1", schedulingMode: "FIXED" }])
        .mockResolvedValueOnce([
          {
            clinicalEpisode: {
              plannedEndsOn: null,
              programInstance: { endsOn: CHECKOUT_ENDS },
            },
          },
        ])
        .mockResolvedValueOnce([]);

      placeConfirmed.mockResolvedValue({
        placed: 0,
        placedIds: [],
        missingCabinNames: [],
        failures: [
          {
            orderId: "ord-limf-1",
            procedureCode: "SVC-LIMFODRENAJ",
            procedureName: "Limfodrenaj",
            reason,
            ymd: "2027-01-01",
          },
        ],
      });

      const result = await prescribeExtras("ep-hamide", [
        { procedureCode: "SVC-LIMFODRENAJ", qty: 1 },
      ]);

      expect(mocked.procedureOrder.deleteMany).not.toHaveBeenCalled();
      expect(mocked.procedureOrder.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["ord-limf-1"] } },
        data: { cancelReason: "await_checkout_morning", resourceId: null },
      });
      expect(result.orderIds).toEqual([]);
      expect(result.misses[0]?.reason).toBe(reason);
    },
  );

  it("placeHeldExtrasOnCheckoutMorning seats cabin when guest accepts", async () => {
    mocked.procedureOrder.findMany
      .mockResolvedValueOnce([
        {
          id: "ord-limf-1",
          procedureCode: "SVC-LIMFODRENAJ",
          procedureName: "Limfodrenaj",
          procedureType: { openAttendance: false },
        },
      ])
      .mockResolvedValueOnce([]);

    placeConfirmed.mockResolvedValue({
      placed: 1,
      placedIds: ["ord-limf-1"],
      missingCabinNames: [],
      failures: [],
    });

    const result = await placeHeldExtrasOnCheckoutMorning("ep-hamide", "user-1");

    expect(listClinicDays).toHaveBeenCalledWith("2027-01-02", "2027-01-02");
    expect(placeConfirmed).toHaveBeenCalledWith(
      ["ord-limf-1"],
      expect.objectContaining({
        checkoutMorning: true,
        pinStrict: true,
        pinYmdByOrderId: { "ord-limf-1": "2027-01-02" },
      }),
    );
    expect(result.placed).toBe(1);
    expect(result.misses).toEqual([]);
    expect(mocked.procedureOrder.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["ord-limf-1"] } },
      data: { status: "PENDING_PAY", cancelReason: null },
    });
  });

  it("releaseHeldExtras removes held draft when guest declines", async () => {
    mocked.procedureOrder.findMany.mockResolvedValueOnce([{ id: "ord-limf-1" }]);
    mocked.procedureOrder.deleteMany.mockResolvedValueOnce({ count: 1 });

    const n = await releaseHeldExtras("ep-hamide");

    expect(n).toBe(1);
    expect(mocked.procedureOrder.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ["ord-limf-1"] } },
    });
  });
});