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
  };
});

jest.mock("@/domain/sanatorium/extras-assign.service", () => ({
  applyExtraRemovals: jest.fn(),
  prescribeExtras: jest.fn(),
}));

import { commitPackageAssign } from "@/domain/sanatorium/package-assign-commit.service";
import {
  adjustPackageAssign,
  assignPackageMenuLines,
} from "@/domain/sanatorium/package-assign.service";
import { prescribeExtras } from "@/domain/sanatorium/extras-assign.service";

const adjust = adjustPackageAssign as jest.Mock;
const assign = assignPackageMenuLines as jest.Mock;
const extras = prescribeExtras as jest.Mock;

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
});
