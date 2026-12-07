const prismaMock = {
  labOrder: { findFirst: jest.fn() },
  labRawResult: { findMany: jest.fn() },
};

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
jest.mock("@/lib/baku-day", () => ({
  bakuDateKey: () => "2026-12-07",
  bakuDayBounds: () => ({ start: new Date("2026-12-06T20:00:00Z"), end: new Date("2026-12-07T20:00:00Z") }),
}));

import {
  closedOrderReason,
  findClosedOrderForAnalyte,
  isClosedOrderStatus,
  loadRawResultOutcomes,
  parseClosedOrderReason,
  toRawResultOutcome,
} from "@/domain/lab/lab-closed-order";

describe("closed order reason", () => {
  it("round-trips the closed statuses", () => {
    for (const status of ["PUBLISHED", "COMPLETED", "CANCELLED"] as const) {
      expect(parseClosedOrderReason(closedOrderReason(status))).toBe(status);
      expect(isClosedOrderStatus(status)).toBe(true);
    }
  });

  it("ignores other reasons and open statuses", () => {
    expect(parseClosedOrderReason(null)).toBeNull();
    expect(parseClosedOrderReason("NO_CODE_MAP")).toBeNull();
    expect(parseClosedOrderReason("ORDER_CLOSED:ORDERED")).toBeNull();
    expect(isClosedOrderStatus("ORDERED")).toBe(false);
    expect(isClosedOrderStatus("RESULT_READY")).toBe(false);
  });
});

describe("toRawResultOutcome", () => {
  it("reports CLOSED with the order status for a closed order", () => {
    expect(toRawResultOutcome({ id: "r1", distState: "STORED", distReason: "ORDER_CLOSED:PUBLISHED" })).toEqual({
      id: "r1",
      distState: "STORED",
      status: "CLOSED",
      orderClosed: true,
      orderStatus: "PUBLISHED",
    });
  });

  it("keeps the distribution state when the order is not closed", () => {
    expect(toRawResultOutcome({ id: "r2", distState: "STORED", distReason: null })).toEqual({
      id: "r2",
      distState: "STORED",
      status: "STORED",
      orderClosed: false,
      orderStatus: null,
    });
    expect(toRawResultOutcome({ id: "r3", distState: "CONFLICT", distReason: null }).orderClosed).toBe(false);
  });
});

describe("findClosedOrderForAnalyte", () => {
  beforeEach(() => jest.clearAllMocks());

  const base = {
    organizationId: "org-1",
    patientRefId: "p1",
    analyteCode: "WBC",
    anchor: new Date("2026-12-07T08:00:00Z"),
    visitId: "v1",
    clinicalEpisodeId: null,
  };

  it("searches only closed statuses for an order containing the analyte", async () => {
    prismaMock.labOrder.findFirst.mockResolvedValue({ id: "o1", status: "PUBLISHED" });
    await expect(findClosedOrderForAnalyte(base)).resolves.toEqual({ id: "o1", status: "PUBLISHED" });
    const where = prismaMock.labOrder.findFirst.mock.calls[0][0].where;
    expect(where.status).toEqual({ in: ["PUBLISHED", "COMPLETED", "CANCELLED"] });
    expect(where.organizationId).toBe("org-1");
    expect(where.patientRefId).toBe("p1");
    expect(where.items.some.diagnosticService.analytes.some.code).toBe("WBC");
    expect(where.OR).toEqual(expect.arrayContaining([{ visitId: "v1" }]));
  });

  it("returns null when there is no closed order", async () => {
    prismaMock.labOrder.findFirst.mockResolvedValue(null);
    await expect(findClosedOrderForAnalyte(base)).resolves.toBeNull();
  });
});

describe("loadRawResultOutcomes", () => {
  beforeEach(() => jest.clearAllMocks());

  it("maps stored rows to outcomes and skips the query for an empty batch", async () => {
    await expect(loadRawResultOutcomes("org-1", [])).resolves.toEqual([]);
    expect(prismaMock.labRawResult.findMany).not.toHaveBeenCalled();

    prismaMock.labRawResult.findMany.mockResolvedValue([
      { id: "a", distState: "STORED", distReason: "ORDER_CLOSED:COMPLETED" },
      { id: "b", distState: "DISTRIBUTED", distReason: null },
    ]);
    const out = await loadRawResultOutcomes("org-1", ["a", "b"]);
    expect(out.map((o) => [o.id, o.status, o.orderClosed])).toEqual([
      ["a", "CLOSED", true],
      ["b", "DISTRIBUTED", false],
    ]);
    expect(prismaMock.labRawResult.findMany.mock.calls[0][0].where).toEqual({
      organizationId: "org-1",
      id: { in: ["a", "b"] },
    });
  });
});
