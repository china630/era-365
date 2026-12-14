jest.mock("@/lib/prisma", () => ({
  prisma: {
    procedureOrder: { findMany: jest.fn() },
    labOrder: { findMany: jest.fn() },
    visit: { findMany: jest.fn() },
    diagnosticService: { findMany: jest.fn() },
    user: { findMany: jest.fn() },
  },
}));

import { prisma } from "@/lib/prisma";
import { loadPaidPunchReport } from "@/domain/reports/paid-punch-report";

const db = prisma as unknown as {
  procedureOrder: { findMany: jest.Mock };
  labOrder: { findMany: jest.Mock };
  visit: { findMany: jest.Mock };
  diagnosticService: { findMany: jest.Mock };
  user: { findMany: jest.Mock };
};

const range = { from: "2026-12-01", to: "2026-12-14" };

describe("paid-punch report room", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    db.procedureOrder.findMany.mockResolvedValue([]);
    db.labOrder.findMany.mockResolvedValue([]);
    db.visit.findMany.mockResolvedValue([]);
    db.diagnosticService.findMany.mockResolvedValue([]);
    db.user.findMany.mockResolvedValue([]);
  });

  it("shows episode 511 for a lab whose copied room is 711 and filters on the episode", async () => {
    db.labOrder.findMany.mockResolvedValue([
      {
        id: "lab1",
        testCode: "LAB-CBC",
        amountNet: 10,
        paidAt: new Date("2026-12-02T08:00:00Z"),
        settledAt: null,
        roomNumber: "711",
        paidByUserId: null,
        prescribedByPractitionerId: null,
        patientRef: { fullName: "Guest" },
        prescribedByPractitioner: null,
        episode: { roomNumber: "511", careDoctors: [] },
        items: [{ serviceCode: "LAB-CBC" }],
      },
    ]);

    const report = await loadPaidPunchReport({ ...range, kind: "lab", room: "511" });
    expect(report.items.map((row) => row.room)).toEqual(["511"]);

    const where = db.labOrder.findMany.mock.calls[0][0].where;
    const roomClause = (where.AND as unknown[]).find((clause) =>
      JSON.stringify(clause).includes("511"),
    );
    expect(roomClause).toEqual({
      episode: { roomNumber: { contains: "511", mode: "insensitive" } },
    });
  });

  it("uses the visit door when the visit has no episode", async () => {
    db.visit.findMany.mockResolvedValue([
      {
        id: "v1",
        amountNet: 15,
        paidAt: new Date("2026-12-02T08:00:00Z"),
        settledAt: null,
        roomNumber: "204",
        paidByUserId: null,
        patientRef: { fullName: "Walk" },
        practitioner: { fullName: "Doc" },
        clinicalEpisode: null,
        serviceLines: [{ serviceCode: "CONSULT", description: "Consult", amount: 15 }],
      },
    ]);

    const report = await loadPaidPunchReport({
      ...range,
      kind: "diagnostic",
      room: "204",
    });
    expect(report.items.map((row) => row.room)).toEqual(["204"]);

    const where = db.visit.findMany.mock.calls[0][0].where;
    const roomClause = (where.AND as unknown[]).find((clause) =>
      JSON.stringify(clause).includes("204"),
    );
    expect(roomClause).toEqual({
      OR: [
        { clinicalEpisode: { roomNumber: { contains: "204", mode: "insensitive" } } },
        {
          clinicalEpisodeId: null,
          roomNumber: { contains: "204", mode: "insensitive" },
        },
      ],
    });
  });

  it("ignores a stale visit copy when the episode door is 511", async () => {
    db.visit.findMany.mockResolvedValue([
      {
        id: "v2",
        amountNet: 15,
        paidAt: new Date("2026-12-02T08:00:00Z"),
        settledAt: null,
        roomNumber: "711",
        paidByUserId: null,
        patientRef: { fullName: "Guest" },
        practitioner: { fullName: "Doc" },
        clinicalEpisode: { roomNumber: "511" },
        serviceLines: [{ serviceCode: "CONSULT", description: "Consult", amount: 15 }],
      },
    ]);

    const report = await loadPaidPunchReport({ ...range, kind: "diagnostic", room: "511" });
    expect(report.items.map((row) => row.room)).toEqual(["511"]);
    const where = db.visit.findMany.mock.calls[0][0].where;
    const roomClause = (where.AND as unknown[]).find((clause) =>
      JSON.stringify(clause).includes("clinicalEpisode"),
    ) as { OR: unknown[] };
    expect(roomClause.OR[0]).toEqual({
      clinicalEpisode: { roomNumber: { contains: "511", mode: "insensitive" } },
    });
  });
});
