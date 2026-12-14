jest.mock("@/lib/prisma", () => ({
  prisma: {
    clinicalEpisode: { findUnique: jest.fn() },
    procedureOrder: { findMany: jest.fn() },
    labOrder: { findMany: jest.fn() },
    visit: { findMany: jest.fn() },
  },
}));

import { prisma } from "@/lib/prisma";
import { liveStayRoom } from "@/domain/stay/live-stay-room";
import {
  amountForLedgerRow,
  isLabCompleted,
  isProcedureCompleted,
  isVisitCompleted,
  loadPatientAssignmentLedger,
  sumLedgerTotals,
  visitLinesAreInPackage,
} from "@/domain/reports/patient-assignment-ledger";

const db = prisma as unknown as {
  clinicalEpisode: { findUnique: jest.Mock };
  procedureOrder: { findMany: jest.Mock };
  labOrder: { findMany: jest.Mock };
  visit: { findMany: jest.Mock };
};

describe("patient-assignment-ledger", () => {
  it("marks full completion only", () => {
    expect(isProcedureCompleted("COMPLETED")).toBe(true);
    expect(isProcedureCompleted("PENDING_PAY")).toBe(false);
    expect(isProcedureCompleted("UNPAID_MISSED")).toBe(false);
    expect(isLabCompleted("PUBLISHED")).toBe(true);
    expect(isLabCompleted("ORDERED")).toBe(false);
    expect(isVisitCompleted("COMPLETED")).toBe(true);
    expect(isVisitCompleted("IN_PROGRESS")).toBe(false);
  });

  it("does not treat empty visit lines as in-package", () => {
    expect(visitLinesAreInPackage([])).toBe(false);
    expect(visitLinesAreInPackage([{ inPackage: true }])).toBe(true);
    expect(
      visitLinesAreInPackage([{ inPackage: true }, { inPackage: false }]),
    ).toBe(false);
  });

  it("amounts only after payment acceptance; package burns stay 0", () => {
    expect(
      amountForLedgerRow({
        completed: true,
        amountNet: 40,
        inPackage: true,
        settledAt: null,
        kind: "lab",
      }),
    ).toBe(0);
    expect(
      amountForLedgerRow({
        completed: true,
        amountNet: 40,
        inPackage: false,
        settledAt: null,
        kind: "lab",
      }),
    ).toBe(0);
    expect(
      amountForLedgerRow({
        completed: true,
        amountNet: 40,
        inPackage: false,
        settledAt: new Date("2026-11-01"),
        kind: "lab",
      }),
    ).toBe(40);
    expect(
      amountForLedgerRow({
        completed: true,
        amountNet: 25,
        inPackage: false,
        paymentReceiptRef: "R-1",
        kind: "procedure",
      }),
    ).toBe(25);
    expect(
      amountForLedgerRow({
        completed: false,
        amountNet: 25,
        inPackage: false,
        paymentReceiptRef: "R-1",
        kind: "procedure",
      }),
    ).toBe(0);
  });

  it("shows the episode door when the lab copy is stale, and keeps filter 511", async () => {
    db.clinicalEpisode.findUnique.mockResolvedValue({
      id: "ep1",
      status: "OPEN",
      roomNumber: "511",
      programCode: "PKG",
      patientRefId: "p1",
      patientRef: { firstName: "A", lastName: "B", refCode: "P1" },
    });
    db.procedureOrder.findMany.mockResolvedValue([]);
    db.labOrder.findMany.mockResolvedValue([
      {
        id: "lab1",
        testCode: "LAB-CBC",
        status: "ORDERED",
        amountNet: 0,
        inPackage: true,
        settledAt: null,
        roomNumber: "711",
        scheduledCollectionAt: new Date("2026-12-02T08:00:00Z"),
        createdAt: new Date("2026-12-02T08:00:00Z"),
        items: [{ serviceCode: "LAB-CBC", diagnosticService: { titleAz: "CBC" } }],
      },
    ]);
    db.visit.findMany.mockResolvedValue([
      {
        id: "v1",
        status: "IN_PROGRESS",
        amountNet: 0,
        settledAt: null,
        roomNumber: "711",
        createdAt: new Date("2026-12-02T09:00:00Z"),
        appointment: null,
        serviceLines: [],
      },
    ]);

    const open = await loadPatientAssignmentLedger({ episodeId: "ep1" });
    expect(open?.rows.map((row) => row.roomNumber)).toEqual(["511", "511"]);
    expect(open?.rooms).toEqual(["511"]);

    const filtered = await loadPatientAssignmentLedger({
      episodeId: "ep1",
      roomNumber: "511",
    });
    expect(filtered?.rows.map((row) => row.id)).toEqual(["lab:lab1", "visit:v1"]);
    expect(filtered?.rooms).toEqual(["511"]);

    const stale = await loadPatientAssignmentLedger({
      episodeId: "ep1",
      roomNumber: "711",
    });
    expect(stale?.rows).toEqual([]);
    expect(stale?.rooms).toEqual(["511"]);
  });

  it("falls back to the visit door only when the visit has no episode", () => {
    expect(
      liveStayRoom({
        hasEpisode: true,
        episode: { roomNumber: "511" },
        visitRoom: "711",
      }),
    ).toBe("511");
    expect(liveStayRoom({ hasEpisode: false, visitRoom: "204" })).toBe("204");
  });

  it("sums totals", () => {
    expect(
      sumLedgerTotals([
        {
          id: "a",
          kind: "lab",
          code: "X",
          name: "X",
          assigned: 1,
          completed: 1,
          scheduledAt: null,
          scheduledAtLabel: null,
          roomNumber: "101",
          amount: 10.5,
          inPackage: false,
          status: "COMPLETED",
        },
        {
          id: "b",
          kind: "procedure",
          code: "Y",
          name: "Y",
          assigned: 1,
          completed: 0,
          scheduledAt: null,
          scheduledAtLabel: null,
          roomNumber: null,
          amount: 0,
          inPackage: false,
          status: "PENDING_PAY",
        },
      ]),
    ).toEqual({ assigned: 2, completed: 1, amount: 10.5 });
  });
});
