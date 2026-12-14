jest.mock("@/lib/prisma", () => ({
  prisma: {
    procedureOrder: { findMany: jest.fn(), findUnique: jest.fn(), updateMany: jest.fn() },
    labOrder: { findMany: jest.fn(), findUnique: jest.fn(), updateMany: jest.fn() },
  },
}));

jest.mock("@/lib/satellite-audit", () => ({ recordClinicAudit: jest.fn() }));

import { prisma } from "@/lib/prisma";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { sweepClosedUnpaid } from "@/domain/ops/closed-unpaid-sweep.service";
import {
  reopenClosedUnpaidLab,
  reopenClosedUnpaidProcedure,
} from "@/domain/ops/closed-unpaid-reopen.service";

const procFind = prisma.procedureOrder.findMany as jest.Mock;
const procUpdate = prisma.procedureOrder.updateMany as jest.Mock;
const labFind = prisma.labOrder.findMany as jest.Mock;
const labUpdate = prisma.labOrder.updateMany as jest.Mock;
const audit = recordClinicAudit as jest.Mock;

describe("sweepClosedUnpaid", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    procUpdate.mockResolvedValue({ count: 1 });
    labUpdate.mockResolvedValue({ count: 1 });
  });

  it("closes a past unpaid procedure without clearing the resource and audits once", async () => {
    procFind
      .mockResolvedValueOnce([
        {
          id: "p1",
          inPackage: false,
          paidAt: null,
          amountNet: 40,
          status: "SCHEDULED",
          scheduledAt: new Date("2026-12-01T08:00:00.000Z"),
          completedAt: null,
        },
      ])
      .mockResolvedValueOnce([]);
    labFind.mockResolvedValue([]);

    const result = await sweepClosedUnpaid(new Date("2026-12-10T20:30:00.000Z"));
    expect(result.procedures).toBe(1);
    expect(procUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "p1", status: "SCHEDULED" },
        data: expect.objectContaining({ status: "CLOSED_UNPAID" }),
      }),
    );
    const data = procUpdate.mock.calls[0][0].data;
    expect(data.resourceId).toBeUndefined();
    expect(audit).toHaveBeenCalledWith(
      expect.anything(),
      "ProcedureOrder",
      "p1",
      "CLOSED_UNPAID",
      expect.anything(),
    );
  });

  it("dry-run counts and does not write", async () => {
    procFind.mockResolvedValue([
      {
        id: "p1",
        inPackage: false,
        paidAt: null,
        amountNet: 12,
        status: "PENDING_PAY",
        scheduledAt: new Date("2026-12-01T08:00:00.000Z"),
        completedAt: null,
      },
    ]);
    labFind.mockResolvedValue([]);
    const result = await sweepClosedUnpaid(new Date("2026-12-10T20:30:00.000Z"), { dryRun: true });
    expect(result.dryRun).toBe(true);
    expect(result.procedures).toBe(1);
    expect(procUpdate).not.toHaveBeenCalled();
    expect(audit).not.toHaveBeenCalled();
  });

  it("skips an open-episode lab and still closes a closed episode or an order with no episode", async () => {
    procFind.mockResolvedValue([]);
    const base = {
      inPackage: false,
      paidAt: null,
      settledAt: null,
      autoPaidStay: false,
      amountNet: 20,
      status: "ORDERED",
      scheduledCollectionAt: null,
      createdAt: new Date("2026-12-01T06:00:00.000Z"),
      testCode: "LAB-BIOCHEM-INFECT",
      items: [],
    };
    labFind
      .mockResolvedValueOnce([
        { ...base, id: "open-lab", episode: { status: "OPEN" } },
        { ...base, id: "closed-lab", episode: { status: "CLOSED" } },
        { ...base, id: "orphan-lab", episode: null },
      ])
      .mockResolvedValueOnce([]);

    const result = await sweepClosedUnpaid(new Date("2026-12-10T20:30:00.000Z"));
    expect(result.labs).toBe(2);
    expect(result.procedures).toBe(0);
    expect(labFind.mock.calls[0][0].where.NOT).toEqual({ episode: { status: "OPEN" } });
    const closedIds = labUpdate.mock.calls.map((call) => call[0].where.id).sort();
    expect(closedIds).toEqual(["closed-lab", "orphan-lab"]);
    expect(labUpdate.mock.calls.some((call) => call[0].where.id === "open-lab")).toBe(false);
  });

  it("is idempotent when nothing matches", async () => {
    procFind.mockResolvedValue([]);
    labFind.mockResolvedValue([]);
    const result = await sweepClosedUnpaid(new Date("2026-12-10T20:30:00.000Z"));
    expect(result.procedures).toBe(0);
    expect(result.labs).toBe(0);
    expect(procUpdate).not.toHaveBeenCalled();
  });
});

describe("reopenClosedUnpaid", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("moves a procedure back to awaiting payment and audits", async () => {
    (prisma.procedureOrder.findUnique as jest.Mock).mockResolvedValue({
      id: "p1",
      status: "CLOSED_UNPAID",
    });
    procUpdate.mockResolvedValue({ count: 1 });
    const out = await reopenClosedUnpaidProcedure({
      id: "p1",
      target: "AWAITING",
      userId: "user-1",
    });
    expect(out.status).toBe("PENDING_PAY");
    expect(procUpdate.mock.calls[0][0].data.paidAt).toBeNull();
    expect(audit).toHaveBeenCalledWith(
      { userId: "user-1" },
      "ProcedureOrder",
      "p1",
      "CLOSED_UNPAID_REOPEN",
      expect.anything(),
    );
  });

  it("stamps paidAt when the client pays later", async () => {
    (prisma.labOrder.findUnique as jest.Mock).mockResolvedValue({
      id: "l1",
      status: "CLOSED_UNPAID",
    });
    labUpdate.mockResolvedValue({ count: 1 });
    const out = await reopenClosedUnpaidLab({ id: "l1", target: "PAID", userId: "user-1" });
    expect(out.status).toBe("ORDERED");
    expect(labUpdate.mock.calls[0][0].data.paidAt).toEqual(expect.any(Date));
    expect(labUpdate.mock.calls[0][0].data.settledAt).toEqual(expect.any(Date));
  });

  it("refuses a row that is not closed-unpaid", async () => {
    (prisma.procedureOrder.findUnique as jest.Mock).mockResolvedValue({
      id: "p1",
      status: "NO_SHOW",
    });
    await expect(
      reopenClosedUnpaidProcedure({ id: "p1", target: "PAID", userId: "user-1" }),
    ).rejects.toMatchObject({ code: "INVALID_STATUS" });
  });
});
