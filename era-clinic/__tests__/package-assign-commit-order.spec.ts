import { PackageAssignError } from "@/domain/sanatorium/package-assign.service";

jest.mock("@/lib/episode-write-lock", () => ({
  withEpisodeWriteLock: (_id: string, fn: () => Promise<unknown>) => fn(),
}));

jest.mock("@/domain/sanatorium/assign-line-guard", () => ({
  applyAssignLineGuards: jest.fn(),
  assertAssignLineCount: jest.fn(),
  assertPackageAssignStart: jest.fn(),
}));

jest.mock("@/domain/sanatorium/package-assign.service", () => {
  const actual = jest.requireActual<typeof import("@/domain/sanatorium/package-assign.service")>(
    "@/domain/sanatorium/package-assign.service",
  );
  return {
    ...actual,
    reconcilePackageAssignCard: jest.fn(),
    adjustPackageAssign: jest.fn(),
    assignPackageMenuLines: jest.fn(),
    applyPreferredMasseurs: jest.fn(),
    resolvePackageStart: jest.fn(),
    rememberedSaxlaHour: jest.fn(),
    rememberedSaxlaStartHm: jest.fn(),
  };
});

jest.mock("@/domain/sanatorium/extras-assign.service", () => ({
  applyExtraRemovals: jest.fn(),
  prescribeExtras: jest.fn(),
}));

jest.mock("@/domain/sanatorium/package-assign-seating-budget", () => ({
  resolvePackageAssignSeatingBudgetMs: jest.fn(async () => 60_000),
  clampPackageAssignSeatingBudgetMs: (n: number) => n,
  PACKAGE_ASSIGN_SEATING_BUDGET_MS_DEFAULT: 60_000,
}));

import { commitPackageAssign } from "@/domain/sanatorium/package-assign-commit.service";
import { packageAssignAuditPayload } from "@/domain/sanatorium/package-assign-audit";
import {
  adjustPackageAssign,
  assignPackageMenuLines,
  rememberedSaxlaHour,
  rememberedSaxlaStartHm,
  resolvePackageStart,
} from "@/domain/sanatorium/package-assign.service";
import { prescribeExtras } from "@/domain/sanatorium/extras-assign.service";
import { bakuHourMinute, parseBakuDateTime } from "@/lib/baku-day";

const adjust = adjustPackageAssign as jest.Mock;
const assign = assignPackageMenuLines as jest.Mock;
const extras = prescribeExtras as jest.Mock;
const resolveStart = resolvePackageStart as jest.Mock;
const remembered = rememberedSaxlaHour as jest.Mock;
const rememberedHm = rememberedSaxlaStartHm as jest.Mock;

describe("commitPackageAssign order", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    adjust.mockResolvedValue({ cancelled: 1 });
    assign.mockResolvedValue({
      placed: 1,
      orderIds: ["ord-1"],
      misses: [],
      unplaced: [],
      rememberedHour: null,
      searchHour: null,
      softWarn: null,
    });
    extras.mockResolvedValue({
      orderIds: [],
      labOrderIds: [],
      visitIds: [],
      misses: [],
    });
    resolveStart.mockResolvedValue(parseBakuDateTime("2026-11-02", "12:00"));
    remembered.mockResolvedValue(null);
    rememberedHm.mockResolvedValue(null);
  });

  it("adjusts and places package lines before paid extras", async () => {
    const order: string[] = [];
    adjust.mockImplementation(async () => {
      order.push("adjust");
      return { cancelled: 1 };
    });
    assign.mockImplementation(async () => {
      order.push("assign");
      return { placed: 1, orderIds: ["ord-1"], misses: [], unplaced: [] };
    });
    extras.mockImplementation(async () => {
      order.push("extras");
      return { orderIds: [], labOrderIds: [], visitIds: [], misses: [] };
    });
    await commitPackageAssign("ep-1", {
      adjust: [{ procedureCode: "SVC-MASSAGE", cancelAllActive: true }],
      lines: [{ procedureCode: "SVC-MASSAGE", qty: 1 }],
      extras: { lines: [{ procedureCode: "SVC-MASSAGE", qty: 1 }] },
    });
    expect(order).toEqual(["adjust", "assign", "extras"]);
  });

  it("passes the first-save start clock through to paid extras", async () => {
    await commitPackageAssign("ep-1", {
      startOn: "2026-12-20",
      startHour: 15,
      extras: { lines: [{ procedureCode: "SVC-MASSAGE", qty: 1 }] },
    });
    expect(extras).toHaveBeenCalledTimes(1);
    const startArg = extras.mock.calls[0]![4] as Date;
    expect(extras.mock.calls[0]![5]).toEqual(
      expect.objectContaining({
        cabinBag: expect.objectContaining({ seatingBudgetMs: 60_000, deadlineMs: expect.any(Number) }),
      }),
    );
    expect(startArg.getTime()).toBe(parseBakuDateTime("2026-12-20", "15:00").getTime());
    expect(bakuHourMinute(startArg).hour).toBe(15);
  });

  it("still returns QUOTA_REMAINING from prescribeExtras after package lines", async () => {
    extras.mockRejectedValue(
      new PackageAssignError(
        "Use package remaining before a paid extra",
        "QUOTA_REMAINING",
        409,
        [],
        [
          {
            procedureCode: "SVC-MASSAGE",
            procedureName: "Massage",
            quotaCode: "SVC-MASSAGE",
            remaining: 2,
            quotaTotal: 72,
          },
        ],
      ),
    );
    await expect(
      commitPackageAssign("ep-1", {
        lines: [{ procedureCode: "SVC-MASSAGE", qty: 1 }],
        extras: { lines: [{ procedureCode: "SVC-MASSAGE", qty: 1 }] },
      }),
    ).rejects.toMatchObject({
      code: "QUOTA_REMAINING",
      quota: [expect.objectContaining({ procedureName: "Massage", remaining: 2, quotaTotal: 72 })],
    });
    expect(assign).toHaveBeenCalled();
    expect(extras).toHaveBeenCalled();
  });

  it("returns placedLaterWarnings from package lines for commit response and audit payload", async () => {
    const warnings = [
      {
        code: "SVC-PARA",
        name: "Parafin",
        placedAt: "2027-01-01T09:00:00.000Z",
        skippedDays: [{ date: "2026-12-29", reason: "outside_hours" }],
      },
    ];
    assign.mockResolvedValue({
      placed: 1,
      orderIds: ["ord-1"],
      misses: [],
      unplaced: [],
      rememberedHour: 15,
      searchHour: 15,
      softWarn: null,
      placedLaterWarnings: warnings,
    });
    const result = await commitPackageAssign("ep-1", {
      lines: [{ procedureCode: "SVC-PARA", qty: 1 }],
    });
    expect(result.placedLaterWarnings).toEqual(warnings);
    const audit = packageAssignAuditPayload({
      lineCount: 1,
      placed: result.placed,
      placedLaterWarnings: result.placedLaterWarnings,
    });
    expect(audit.placedLaterWarnings).toEqual([
      {
        code: "SVC-PARA",
        name: "Parafin",
        placedAt: "2027-01-01T09:00:00.000Z",
        skippedDays: [{ date: "2026-12-29", reason: "outside_hours" }],
      },
    ]);
  });
});
