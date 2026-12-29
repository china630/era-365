const findMany = jest.fn();
const findFirst = jest.fn();
const create = jest.fn();
const transaction = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    posTable: {
      findMany: (...args: unknown[]) => findMany(...args),
      findFirst: (...args: unknown[]) => findFirst(...args),
      create: (...args: unknown[]) => create(...args),
    },
    $transaction: (ops: unknown) => transaction(ops),
  },
}));

jest.mock("@era/satellite-kit", () => ({
  describeStaffCredentialRouteError: () => null,
  IndustryModuleInactiveError: class extends Error {},
  SatelliteChannelDisabledError: class extends Error {},
}));

jest.mock("@era/satellite-kit/billing/gate", () => ({
  isSatelliteBillingBlockedError: () => false,
}));

import { describeRouteError } from "@/lib/api-utils";
import { describeTableRouteError } from "@/lib/pos-table-route-error";
import { outletPosTableCodesConflict } from "@/lib/hall.service";
import {
  bulkCreatePosTables,
  resolvePosTableCreateFields,
  suggestBulkStartNumber,
} from "@/lib/hall.service";
import { TABLE_DUPLICATE_CODE } from "@/lib/pos-table-errors";
import { Prisma } from "@prisma/client";

describe("resolvePosTableCreateFields", () => {
  beforeEach(() => {
    findMany.mockReset();
  });

  it("auto-numbers when code is empty", async () => {
    findMany.mockResolvedValue([{ code: "01" }, { code: "02" }]);
    await expect(resolvePosTableCreateFields("out-1", { code: "", name: "" })).resolves.toEqual({
      code: "03",
      name: "03",
    });
  });

  it("uses typed code and name", async () => {
    findMany.mockResolvedValue([]);
    await expect(
      resolvePosTableCreateFields("out-1", { code: "VIP-1", name: "Terrace 1" }),
    ).resolves.toEqual({ code: "VIP-1", name: "Terrace 1" });
  });
});

describe("bulkCreatePosTables", () => {
  beforeEach(() => {
    findMany.mockReset();
    create.mockReset();
    transaction.mockReset();
    findMany
      .mockResolvedValueOnce([{ code: "01" }])
      .mockResolvedValueOnce([{ posX: 0, posY: 0, width: 96, height: 96 }]);
    create.mockImplementation(({ data }: { data: { code: string } }) =>
      Promise.resolve({ id: `id-${data.code}`, code: data.code, name: data.code }),
    );
    transaction.mockImplementation((ops: Array<Promise<unknown>>) => Promise.all(ops));
  });

  it("skips numeric-equivalent code when 1 exists but bulk asks for 01", async () => {
    findMany.mockReset();
    transaction.mockReset();
    create.mockReset();
    findMany
      .mockResolvedValueOnce([{ code: "1" }])
      .mockResolvedValueOnce([]);
    create.mockImplementation(({ data }: { data: { code: string } }) =>
      Promise.resolve({ id: `id-${data.code}`, code: data.code, name: data.code }),
    );
    transaction.mockImplementation((ops: Array<Promise<unknown>>) => Promise.all(ops));
    const result = await bulkCreatePosTables({
      organizationId: "org-1",
      outletId: "out-1",
      count: 2,
      startNumber: 1,
      seats: 4,
      hallId: null,
    });
    expect(result.skipped).toContain("1");
    expect(result.created.map((r) => r.code)).toEqual(["2", "3"]);
  });

  it("skips existing codes and creates the rest with grid positions", async () => {
    const result = await bulkCreatePosTables({
      organizationId: "org-1",
      outletId: "out-1",
      count: 3,
      startNumber: 1,
      seats: 4,
      hallId: null,
    });
    expect(result.skipped).toEqual(["01"]);
    expect(result.created.map((r) => r.code)).toEqual(["02", "03", "04"]);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ code: "02", posX: 120, posY: 0 }),
      }),
    );
  });
});

describe("outletPosTableCodesConflict (manual code)", () => {
  it("treats 5 and 05 as distinct codes", () => {
    expect(outletPosTableCodesConflict(["05"], "5")).toBe(false);
    expect(outletPosTableCodesConflict(["5"], "05")).toBe(false);
    expect(outletPosTableCodesConflict(["05"], "05")).toBe(true);
  });
});

describe("TABLE_DUPLICATE route errors", () => {
  it("maps Prisma P2002 on PosTable only via describeTableRouteError", () => {
    const err = new Prisma.PrismaClientKnownRequestError("Unique constraint", {
      code: "P2002",
      clientVersion: "test",
      meta: { modelName: "PosTable", target: ["outlet_id", "code"] },
    });
    const tableDescribed = describeTableRouteError(err);
    expect(tableDescribed?.status).toBe(409);
    expect(tableDescribed?.body.code).toBe(TABLE_DUPLICATE_CODE);

    const globalDescribed = describeRouteError(err);
    expect(globalDescribed.status).toBe(500);
  });

  it("leaves MenuCategory P2002 as 500 via describeRouteError (master behavior)", () => {
    const err = new Prisma.PrismaClientKnownRequestError("Unique constraint", {
      code: "P2002",
      clientVersion: "test",
      meta: { modelName: "MenuCategory", target: ["outlet_id", "code"] },
    });
    const described = describeRouteError(err);
    expect(described.status).toBe(500);
    expect(described.body.code).toBeUndefined();
  });
});

describe("suggestBulkStartNumber", () => {
  it("returns max numeric + 1", () => {
    expect(suggestBulkStartNumber(["01", "T-05", "12"])).toBe(13);
  });
});