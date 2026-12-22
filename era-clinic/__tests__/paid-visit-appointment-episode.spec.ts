/**
 * @jest-environment node
 */
jest.mock("@/lib/prisma", () => ({
  prisma: {
    clinicalEpisode: { findFirst: jest.fn() },
    paidVisitEntitlement: {
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    appointment: { create: jest.fn() },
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
import { createAppointmentWithVisit } from "@/domain/appointment/appointment-calendar.service";
import { parseBakuDateTime } from "@/lib/baku-day";

const db = prisma as unknown as {
  clinicalEpisode: { findFirst: jest.Mock };
  paidVisitEntitlement: {
    findMany: jest.Mock;
    update: jest.Mock;
    updateMany: jest.Mock;
  };
  appointment: { create: jest.Mock };
};

describe("createAppointmentWithVisit paid window + episode", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    db.paidVisitEntitlement.findMany.mockResolvedValue([]);
    db.paidVisitEntitlement.updateMany.mockResolvedValue({ count: 0 });
    db.appointment.create.mockResolvedValue({ id: "appt-1" });
  });

  it("attaches the ambulatory visit to the patient's open ClinicalEpisode", async () => {
    db.clinicalEpisode.findFirst.mockResolvedValue({ id: "ep-open" });
    await createAppointmentWithVisit({
      organizationId: "org-1",
      patientRefId: "pat-1",
      practitionerId: "doc-1",
      scheduledAt: parseBakuDateTime("2026-12-10", "10:00"),
      durationMinutes: 30,
      roomCode: null,
      resourceId: null,
      amountNet: 25,
      serviceLines: [{ serviceCode: "VISIT-GP", description: "GP", amount: 25 }],
    });
    expect(db.appointment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          visit: {
            create: expect.objectContaining({
              clinicalEpisodeId: "ep-open",
              visitContext: "ADDITIONAL_IN_COURSE",
              amountNet: 25,
            }),
          },
        }),
      }),
    );
  });

  it("covers a later VISIT-* appointment at 0 when the doctor window is active", async () => {
    db.clinicalEpisode.findFirst.mockResolvedValue(null);
    db.paidVisitEntitlement.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: "ent-1",
          status: "ACTIVE",
          mode: "UNLIMITED_WINDOW",
          usedVisitsCount: 0,
          validUntil: parseBakuDateTime("2026-12-31", "23:59"),
          practitioner: { id: "doc-1", fullName: "Doc", lastName: "Doc" },
        },
      ]);
    db.paidVisitEntitlement.update.mockResolvedValue({});

    await createAppointmentWithVisit({
      organizationId: "org-1",
      patientRefId: "pat-1",
      practitionerId: "doc-1",
      scheduledAt: parseBakuDateTime("2026-12-10", "10:00"),
      durationMinutes: 30,
      roomCode: null,
      resourceId: null,
      amountNet: 25,
      serviceLines: [{ serviceCode: "VISIT-GP", description: "GP", amount: 25 }],
    });

    expect(db.appointment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          visit: {
            create: expect.objectContaining({
              entitlementId: "ent-1",
              amountNet: 0,
              visitContext: "STANDALONE",
            }),
          },
        }),
      }),
    );
    expect(db.paidVisitEntitlement.update).toHaveBeenCalledWith({
      where: { id: "ent-1" },
      data: { usedVisitsCount: { increment: 1 } },
    });
  });
});
