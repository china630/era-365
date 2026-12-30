const prismaMock = {
  staffOutletAccess: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
    aggregate: jest.fn(),
    deleteMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    findFirstOrThrow: jest.fn(),
  },
  staffRoster: {
    findMany: jest.fn(),
    update: jest.fn(),
    findFirst: jest.fn(),
  },
  outlet: {
    findMany: jest.fn(),
  },
  $transaction: jest.fn(async (fn: (tx: unknown) => unknown) => fn(prismaMock)),
};

jest.mock("@/lib/prisma", () => ({
  get prisma() {
    return prismaMock;
  },
}));

jest.mock("@/lib/fnb-outlet-commercial-resolve", () => ({
  fnbOpsCodeFromCommercialCode: (raw: string) => {
    const t = raw.trim().toUpperCase();
    return t.startsWith("FNB-") ? t.slice(4) : t;
  },
  resolveFnbOutletForCommercialCode: jest.fn(async (_org: string, code: string) => ({
    ok: true,
    outletId: "o1",
    outletCode: code.replace(/^FNB-/, ""),
    via: "ops_code",
  })),
}));

import {
  applyStaffOutletAccessSync,
  hasStaffOutletAccess,
  StaffOutletAccessStaleSyncError,
} from "@/lib/staff-outlet-access.service";

describe("staff-outlet-access", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("hasStaffOutletAccess returns false without row", async () => {
    prismaMock.staffOutletAccess.findFirst.mockResolvedValue(null);
    await expect(hasStaffOutletAccess("org1", "staff1", "out1")).resolves.toBe(false);
  });

  it("hasStaffOutletAccess returns true when row exists", async () => {
    prismaMock.staffOutletAccess.findFirst.mockResolvedValue({ id: "a1" });
    await expect(hasStaffOutletAccess("org1", "staff1", "out1")).resolves.toBe(true);
  });

  it("applyStaffOutletAccessSync rejects stale revision", async () => {
    prismaMock.staffRoster.findMany.mockResolvedValue([
      { id: "s1", cpEmploymentId: "emp-1" },
    ]);
    prismaMock.staffOutletAccess.aggregate.mockResolvedValue({ _max: { cpRevision: 5 } });
    await expect(
      applyStaffOutletAccessSync({
        organizationId: "org1",
        revision: 3,
        assignments: [
          { cpEmploymentId: "emp-1", outletCode: "KAFE", isPrimary: true },
        ],
      }),
    ).rejects.toBeInstanceOf(StaffOutletAccessStaleSyncError);
  });

  it("applyStaffOutletAccessSync creates rows for active outlet", async () => {
    prismaMock.staffRoster.findMany.mockResolvedValue([
      { id: "s1", cpEmploymentId: "emp-1" },
    ]);
    prismaMock.staffOutletAccess.aggregate.mockResolvedValue({ _max: { cpRevision: 1 } });
    prismaMock.outlet.findMany.mockResolvedValue([
      { id: "o1", code: "KAFE", active: true },
    ]);
    prismaMock.staffOutletAccess.findFirst.mockResolvedValue(null);
    prismaMock.staffOutletAccess.findMany.mockResolvedValue([]);
    prismaMock.staffOutletAccess.updateMany.mockResolvedValue({ count: 0 });
    prismaMock.staffOutletAccess.update.mockResolvedValue({ id: "row1" });

    const result = await applyStaffOutletAccessSync({
      organizationId: "org1",
      revision: 2,
      assignments: [{ cpEmploymentId: "emp-1", outletCode: "FNB-KAFE", isPrimary: true }],
    });

    expect(result.applied).toBe(1);
    expect(prismaMock.staffOutletAccess.create).toHaveBeenCalled();
  });
});