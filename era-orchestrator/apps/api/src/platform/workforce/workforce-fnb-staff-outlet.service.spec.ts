import { WorkforceFnbStaffOutletService } from "./workforce-fnb-staff-outlet.service";

describe("WorkforceFnbStaffOutletService", () => {
  it("backfill uses monotonic revision within int4 range", async () => {
    const upsert = jest.fn();
    const findUnique = jest.fn().mockResolvedValue(null);
    const prisma = {
      workforceEmployment: {
        findFirst: jest.fn().mockResolvedValue({ id: "emp1" }),
      },
      commercialOutlet: {
        findMany: jest.fn().mockResolvedValue([
          { id: "co1", code: "FNB-XUDMANI", name: "X", status: "ACTIVE" },
        ]),
      },
      workforceFnbStaffOutletAccess: {
        findUnique,
        upsert,
      },
      $transaction: jest.fn(async (fn) => fn(prisma)),
    };
    const sync = { pushAssignments: jest.fn() };
    const svc = new WorkforceFnbStaffOutletService(prisma as never, sync as never);
    const result = await svc.backfillFromFnbExport("org", [
      { cpEmploymentId: "emp1", outletCode: "XUDMANI", isPrimary: true, cpRevision: 2 },
    ]);
    expect(result.upserted).toBe(1);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ revision: 3 }),
      }),
    );
  });
});