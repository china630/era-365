/**
 * @jest-environment node
 */
jest.mock("@/lib/prisma", () => ({
  prisma: {
    visit: { findUnique: jest.fn(), count: jest.fn(), findMany: jest.fn() },
    paidVisitEntitlement: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    clinicalEpisode: { findFirst: jest.fn() },
  },
}));

jest.mock("@/lib/request-organization", () => ({
  requestOrganizationId: () => "org-1",
}));

jest.mock("@/domain/settings/settings.service", () => ({
  getClinicSettings: jest.fn().mockResolvedValue({
    paidVisitValidityDays: 30,
    paidVisitDefaultMode: "UNLIMITED_WINDOW",
  }),
}));

import { prisma } from "@/lib/prisma";
import { getClinicSettings } from "@/domain/settings/settings.service";
import { parseBakuDateTime } from "@/lib/baku-day";
import { bakuDateKey } from "@/lib/baku-day";
import {
  createPaidVisitEntitlementForVisit,
  expireStalePaidVisitEntitlements,
  findOpenClinicalEpisodeId,
  maybeApplyPaidVisitWindow,
  revokePaidVisitEntitlementForVisit,
} from "@/domain/visit/paid-visit-entitlement.service";

const db = prisma as unknown as {
  visit: { findUnique: jest.Mock; count: jest.Mock; findMany: jest.Mock };
  paidVisitEntitlement: {
    findUnique: jest.Mock;
    findMany: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    updateMany: jest.Mock;
  };
  clinicalEpisode: { findFirst: jest.Mock };
};

describe("paid visit entitlement service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    db.paidVisitEntitlement.findMany.mockResolvedValue([]);
    db.paidVisitEntitlement.updateMany.mockResolvedValue({ count: 0 });
    (getClinicSettings as jest.Mock).mockResolvedValue({
      paidVisitValidityDays: 30,
      paidVisitDefaultMode: "UNLIMITED_WINDOW",
    });
  });

  it("creates a 30-day window when a paid VISIT-* cheque settles", async () => {
    const settledAt = parseBakuDateTime("2026-12-01", "11:00");
    db.visit.findUnique.mockResolvedValue({
      id: "visit-1",
      organizationId: "org-1",
      patientRefId: "pat-1",
      practitionerId: "doc-1",
      clinicalEpisodeId: "ep-1",
      entitlementId: null,
      amountNet: 25,
      settledAt,
      paidAt: settledAt,
      serviceLines: [{ serviceCode: "VISIT-GP" }],
    });
    db.paidVisitEntitlement.findUnique.mockResolvedValue(null);
    db.paidVisitEntitlement.create.mockResolvedValue({ id: "ent-1" });

    await createPaidVisitEntitlementForVisit("visit-1");

    expect(db.paidVisitEntitlement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          sourceVisitId: "visit-1",
          practitionerId: "doc-1",
          patientRefId: "pat-1",
          serviceCode: "VISIT-GP",
          mode: "UNLIMITED_WINDOW",
          status: "ACTIVE",
          usedVisitsCount: 0,
        }),
      }),
    );
    const created = db.paidVisitEntitlement.create.mock.calls[0][0].data;
    expect(bakuDateKey(created.validUntil)).toBe("2026-12-31");
  });

  it("does not open a window for intake or a covered 0 visit", async () => {
    db.visit.findUnique.mockResolvedValue({
      id: "visit-2",
      settledAt: new Date(),
      entitlementId: "ent-1",
      amountNet: 0,
      serviceLines: [{ serviceCode: "VISIT-GP" }],
    });
    await createPaidVisitEntitlementForVisit("visit-2");
    expect(db.paidVisitEntitlement.create).not.toHaveBeenCalled();

    db.visit.findUnique.mockResolvedValue({
      id: "visit-3",
      settledAt: new Date(),
      entitlementId: null,
      amountNet: 40,
      serviceLines: [{ serviceCode: "VISIT-SANATORIUM-INTAKE" }],
    });
    await createPaidVisitEntitlementForVisit("visit-3");
    expect(db.paidVisitEntitlement.create).not.toHaveBeenCalled();
  });

  it("auto-applies an active doctor-scoped window unless forceNewPaid", async () => {
    const validUntil = parseBakuDateTime("2026-12-31", "23:59");
    db.paidVisitEntitlement.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: "ent-1",
          status: "ACTIVE",
          mode: "UNLIMITED_WINDOW",
          usedVisitsCount: 0,
          validUntil,
          practitioner: { id: "doc-1", fullName: "Doc", lastName: "Doc" },
        },
      ]);

    const covered = await maybeApplyPaidVisitWindow({
      patientRefId: "pat-1",
      practitionerId: "doc-1",
      serviceCode: "VISIT-GP",
    });
    expect(covered).toEqual(
      expect.objectContaining({ entitlementId: "ent-1", amountNet: 0 }),
    );

    const skipped = await maybeApplyPaidVisitWindow({
      patientRefId: "pat-1",
      practitionerId: "doc-1",
      serviceCode: "VISIT-GP",
      forceNewPaid: true,
    });
    expect(skipped).toBeNull();
  });

  it("does not cover a SINGLE_VISIT_WINDOW after the follow-up is used", async () => {
    db.paidVisitEntitlement.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: "ent-2",
          status: "ACTIVE",
          mode: "SINGLE_VISIT_WINDOW",
          usedVisitsCount: 1,
          validUntil: parseBakuDateTime("2026-12-31", "23:59"),
          practitioner: { id: "doc-1", fullName: "Doc", lastName: "Doc" },
        },
      ]);
    await expect(
      maybeApplyPaidVisitWindow({
        patientRefId: "pat-1",
        practitionerId: "doc-1",
        serviceCode: "VISIT-GP",
      }),
    ).resolves.toBeNull();
  });

  it("revokes the window when payment is reversed", async () => {
    db.paidVisitEntitlement.findUnique.mockResolvedValue({
      id: "ent-1",
      status: "ACTIVE",
    });
    await revokePaidVisitEntitlementForVisit("visit-1");
    expect(db.paidVisitEntitlement.update).toHaveBeenCalledWith({
      where: { id: "ent-1" },
      data: { status: "REVOKED" },
    });
  });

  it("marks ACTIVE windows EXPIRED after validUntil in Asia/Baku", async () => {
    db.paidVisitEntitlement.findMany.mockResolvedValue([
      { id: "ent-old", validUntil: parseBakuDateTime("2026-12-01", "23:59") },
    ]);
    db.paidVisitEntitlement.updateMany.mockResolvedValue({ count: 1 });
    const count = await expireStalePaidVisitEntitlements(
      parseBakuDateTime("2026-12-02", "00:10"),
    );
    expect(count).toBe(1);
    expect(db.paidVisitEntitlement.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["ent-old"] }, status: "ACTIVE" },
      data: { status: "EXPIRED" },
    });
  });

  it("finds the patient's open clinical episode", async () => {
    db.clinicalEpisode.findFirst.mockResolvedValue({ id: "ep-open" });
    await expect(findOpenClinicalEpisodeId("pat-1")).resolves.toBe("ep-open");
    expect(db.clinicalEpisode.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { patientRefId: "pat-1", status: "OPEN" },
      }),
    );
  });
});
