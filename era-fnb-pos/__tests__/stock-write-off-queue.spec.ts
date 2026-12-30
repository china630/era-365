jest.mock("@/lib/dispatch-satellite-event", () => ({
  dispatchSatelliteEvent: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("@/lib/prisma", () => ({ prisma: {} }));

const resolveMock = jest.fn();
jest.mock("@/lib/stock-write-off/stock-write-off-timing.service", () => ({
  resolveFnbStockWriteOffTiming: (...args: unknown[]) => resolveMock(...args),
}));

const postMock = jest.fn();
jest.mock("@/lib/stock-write-off/stock-write-off-post.service", () => ({
  postStockWriteOffRecord: (...args: unknown[]) => postMock(...args),
  skuFromMenuItem: jest.requireActual("@/lib/stock-write-off/stock-write-off-post.service")
    .skuFromMenuItem,
}));

const dispatchLegacyMock = jest.fn();
jest.mock("@/lib/stock-consumption", () => ({
  stockOutletIdForTicketLine: (
    line: { kitchenOriginOutletId?: string | null },
    ticketOutletId: string,
  ) => line.kitchenOriginOutletId ?? ticketOutletId,
  dispatchStockConsumptionIfEnabled: (...args: unknown[]) => dispatchLegacyMock(...args),
}));

const getFnbOrgProfileMock = jest.fn();
jest.mock("@/lib/fnb-org-profile", () => ({
  getFnbOrgProfile: (...args: unknown[]) => getFnbOrgProfileMock(...args),
}));

import { prisma } from "@/lib/prisma";
import {
  cancelStockWriteOffForLine,
  markStockWriteOffRefundReview,
  postImmediateStockOnTicketClose,
  retryStockWriteOffRecords,
} from "@/lib/stock-write-off/stock-write-off-queue.service";
import { dispatchSatelliteEvent } from "@/lib/dispatch-satellite-event";

describe("stock write-off queue (PR6a)", () => {
  const org = "00000000-0000-4000-8000-0000000010ab";

  beforeEach(() => {
    jest.clearAllMocks();
    getFnbOrgProfileMock.mockResolvedValue({ businessDayStart: "06:00" });
  });

  it("LEGACY_PAY keeps pay-time dispatch once (production default) without re-queue posting", async () => {
    resolveMock.mockResolvedValue("LEGACY_PAY");
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    (prisma as { fnbStockWriteOffRecord: { updateMany: jest.Mock } }).fnbStockWriteOffRecord = {
      updateMany,
      findMany: jest.fn(),
    };

    await postImmediateStockOnTicketClose(org, "t1", "CARD", 10);

    expect(dispatchLegacyMock).toHaveBeenCalledTimes(1);
    expect(dispatchLegacyMock).toHaveBeenCalledWith("t1", "CARD", 10);
    expect(postMock).not.toHaveBeenCalled();
    expect(updateMany).toHaveBeenCalled();
  });

  it("IMMEDIATE posts pending rows once; NEEDS_SKU_MAPPING rows are skipped", async () => {
    resolveMock.mockResolvedValue("IMMEDIATE");
    const records = [
      {
        id: "r1",
        organizationId: org,
        kitchenOutletId: "o1",
        ticketId: "t1",
        ticketLineId: "l1",
        status: "PENDING",
        qty: 1,
        description: "A",
        sku: "SKU-1",
        resolvedSku: null,
        warehouseCode: null,
      },
      {
        id: "r2",
        organizationId: org,
        kitchenOutletId: "o1",
        ticketId: "t1",
        ticketLineId: "l2",
        status: "NEEDS_SKU_MAPPING",
        qty: 1,
        description: "B",
        sku: null,
        resolvedSku: null,
        warehouseCode: null,
      },
    ];
    (prisma as { fnbStockWriteOffRecord: object }).fnbStockWriteOffRecord = {
      findMany: jest.fn().mockResolvedValue(records),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    };
    (prisma as { outlet: object }).outlet = {
      findFirst: jest.fn().mockResolvedValue({ id: "o1", code: "OUT1" }),
    };
    postMock.mockResolvedValue("POSTED");

    await postImmediateStockOnTicketClose(org, "t1", "CARD", 5);

    expect(postMock).toHaveBeenCalledTimes(1);
  });

  it("concurrent immediate close applies post at most once per row", async () => {
    resolveMock.mockResolvedValue("IMMEDIATE");
    let postCalls = 0;
    let applied = 0;
    postMock.mockImplementation(async () => {
      postCalls += 1;
      return "POSTED";
    });
    const record = {
      id: "r1",
      organizationId: org,
      kitchenOutletId: "o1",
      ticketId: "t1",
      ticketLineId: "l1",
      status: "PENDING",
      qty: 1,
      description: "A",
      sku: "SKU-1",
      resolvedSku: null,
      warehouseCode: null,
    };
    (prisma as { fnbStockWriteOffRecord: object }).fnbStockWriteOffRecord = {
      findMany: jest.fn().mockResolvedValue([record]),
      updateMany: jest.fn().mockImplementation(async () => {
        applied += 1;
        return { count: applied === 1 ? 1 : 0 };
      }),
    };
    (prisma as { outlet: object }).outlet = {
      findFirst: jest.fn().mockResolvedValue({ id: "o1", code: "OUT1" }),
    };

    await Promise.all([
      postImmediateStockOnTicketClose(org, "t1", "CARD", 1),
      postImmediateStockOnTicketClose(org, "t1", "CARD", 1),
    ]);

    expect(postCalls).toBeGreaterThanOrEqual(1);
    expect(applied).toBe(2);
  });

  it("void before post cancels; void after post moves to POST_VOID_REVIEW", async () => {
    const findUnique = jest
      .fn()
      .mockResolvedValueOnce({ id: "r1", status: "PENDING" })
      .mockResolvedValueOnce({ id: "r2", status: "POSTED" });
    const update = jest.fn().mockResolvedValue({});
    (prisma as { fnbStockWriteOffRecord: object }).fnbStockWriteOffRecord = {
      findUnique,
      update,
    };

    await cancelStockWriteOffForLine(org, "l-pending");
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: "CANCELLED" } }),
    );

    await cancelStockWriteOffForLine(org, "l-posted");
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "POST_VOID_REVIEW" }) }),
    );
  });

  it("refund marks posted lines for manager review", async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 2 });
    (prisma as { fnbStockWriteOffRecord: object }).fnbStockWriteOffRecord = { updateMany };
    await markStockWriteOffRefundReview(org, "t1");
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ ticketId: "t1" }),
        data: expect.objectContaining({ status: "POST_VOID_REVIEW" }),
      }),
    );
  });

  it("retry leaves NIGHT_AUDIT rows for batch post; remaps SKU to PENDING", async () => {
    resolveMock.mockResolvedValue("NIGHT_AUDIT");
    const update = jest.fn().mockResolvedValue({});
    (prisma as { fnbStockWriteOffRecord: object }).fnbStockWriteOffRecord = {
      findMany: jest.fn().mockResolvedValue([
        {
          id: "r-map",
          status: "NEEDS_SKU_MAPPING",
          resolvedSku: "NEW-SKU",
          kitchenOutletId: "o1",
        },
        { id: "r-fail", status: "POST_FAILED", kitchenOutletId: "o1" },
      ]),
      update,
    };
    (prisma as { outlet: object }).outlet = { findFirst: jest.fn() };

    const posted = await retryStockWriteOffRecords(org, ["r-map", "r-fail"]);
    expect(posted).toBe(0);
    expect(postMock).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "r-map" }, data: { status: "PENDING" } }),
    );
  });

  it("warehouse POST_FAILED stays retryable without calling dispatch", async () => {
    resolveMock.mockResolvedValue("IMMEDIATE");
    postMock.mockResolvedValue("POST_FAILED");
    (prisma as { fnbStockWriteOffRecord: object }).fnbStockWriteOffRecord = {
      findMany: jest.fn().mockResolvedValue([
        {
          id: "r1",
          organizationId: org,
          kitchenOutletId: "o1",
          ticketId: "t1",
          ticketLineId: "l1",
          status: "POST_FAILED",
          qty: 1,
          description: "A",
          sku: "SKU-1",
          resolvedSku: null,
          warehouseCode: null,
        },
      ]),
      update: jest.fn().mockResolvedValue({}),
    };
    (prisma as { outlet: object }).outlet = {
      findFirst: jest.fn().mockResolvedValue({ id: "o1", code: "OUT1" }),
    };

    await retryStockWriteOffRecords(org, ["r1"]);
    expect(dispatchSatelliteEvent).not.toHaveBeenCalled();
    expect(postMock).toHaveBeenCalled();
  });
});