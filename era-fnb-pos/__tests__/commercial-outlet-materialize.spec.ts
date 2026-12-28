import {
  fnbOpsCodeFromCommercialCode,
  syncCommercialOutletsBatch,
  upsertCommercialOutletInFnb,
} from "@/lib/commercial-outlet-materialize";

const upsert = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    outlet: { upsert: (...args: unknown[]) => upsert(...args) },
  },
}));

jest.mock("@/lib/request-organization", () => ({
  enterRequestTenant: jest.fn(),
}));

describe("commercial-outlet materialize", () => {
  beforeEach(() => {
    upsert.mockReset();
    upsert.mockResolvedValue({ id: "o1", code: "XUDMANI", name: "Xudmani", active: true });
  });

  it("strips FNB- prefix for ops codes", () => {
    expect(fnbOpsCodeFromCommercialCode("FNB-XUDMANI")).toBe("XUDMANI");
    expect(fnbOpsCodeFromCommercialCode("fnb-disko")).toBe("DISKO");
  });

  it("upserts by organizationId and normalized code", async () => {
    await upsertCommercialOutletInFnb({
      organizationId: "org-a",
      code: "FNB-DISKO",
      name: "Disko",
      status: "ACTIVE",
    });
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId_code: { organizationId: "org-a", code: "DISKO" } },
        create: expect.objectContaining({ code: "DISKO", active: true }),
        update: expect.objectContaining({ name: "Disko", active: true }),
      }),
    );
  });

  it("deactivates ops row when CP status is SUSPENDED", async () => {
    await upsertCommercialOutletInFnb({
      organizationId: "org-a",
      code: "XUDMANI",
      name: "Xudmani",
      status: "SUSPENDED",
    });
    expect(upsert.mock.calls[0]?.[0]?.update?.active).toBe(false);
  });
});

describe("syncCommercialOutletsBatch", () => {
  beforeEach(() => {
    upsert.mockReset();
    upsert.mockImplementation(({ where }: { where: { organizationId_code: { code: string } } }) => {
      const code = where.organizationId_code.code;
      if (code === "RESTAURANT") {
        throw new Error("Outlet code RESTAURANT is retired");
      }
      return Promise.resolve({ id: `id-${code}`, code, name: code, active: true });
    });
  });

  it("skips retired RESTAURANT and syncs other outlets in the same batch", async () => {
    const result = await syncCommercialOutletsBatch("org-a", [
      { code: "FNB-RESTAURANT", name: "Old", status: "ACTIVE" },
      { code: "FNB-XUDMANI", name: "Xudmani", status: "ACTIVE" },
    ]);
    expect(result.synced).toBe(1);
    expect(result.outlets).toEqual([{ code: "XUDMANI", id: "id-XUDMANI" }]);
    expect(result.skipped).toEqual([
      { code: "FNB-RESTAURANT", reason: "Outlet code RESTAURANT is retired" },
    ]);
  });
});