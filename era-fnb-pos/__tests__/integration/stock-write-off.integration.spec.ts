/** @jest-environment node */
import { runWithSatelliteTenant } from "@era/satellite-kit/tenancy/satellite-tenant-context";
import { prisma } from "@/lib/prisma";
import { upsertStockWriteOffForLines } from "@/lib/stock-write-off/stock-write-off-queue.service";
import { resolveFnbStockWriteOffTiming } from "@/lib/stock-write-off/stock-write-off-timing.service";

jest.mock("@/lib/stock-write-off/stock-write-off-timing.service", () => ({
  resolveFnbStockWriteOffTiming: jest.fn().mockResolvedValue("NIGHT_AUDIT"),
}));

const resolveMock = resolveFnbStockWriteOffTiming as jest.MockedFunction<
  typeof resolveFnbStockWriteOffTiming
>;

describe("FnbStockWriteOffRecord integration", () => {
  const org = `org-stock-${Date.now()}`;
  const withOrg = <T>(fn: () => Promise<T>) => runWithSatelliteTenant({ organizationId: org }, fn);

  afterAll(async () => {
    await withOrg(async () => {
      await prisma.fnbStockWriteOffRecord.deleteMany({ where: { organizationId: org } });
    });
    await prisma.$disconnect();
  });

  it("upserts pending row per ticket line id (idempotent)", async () => {
    resolveMock.mockResolvedValueOnce("NIGHT_AUDIT");
    const lineId = `line-${Date.now()}`;
    const ticketId = `ticket-${Date.now()}`;
    const outletId = `outlet-${Date.now()}`;
  await withOrg(async () => {
    await prisma.outlet.create({
      data: {
        id: outletId,
        organizationId: org,
        code: `TST${Date.now()}`,
        name: "Test",
      },
    });
    const line = {
      id: lineId,
      organizationId: org,
      ticketId,
      kitchenStatus: "FIRED",
      kitchenOriginOutletId: outletId,
      qty: 2,
      description: "Dish",
      lineOp: "NONE" as const,
      menuItem: { recipeSku: "R-SKU", plu: null },
    };
    await upsertStockWriteOffForLines(org, ticketId, outletId, [line]);
    await upsertStockWriteOffForLines(org, ticketId, outletId, [line]);
    const rows = await prisma.fnbStockWriteOffRecord.findMany({
      where: { organizationId: org, ticketLineId: lineId },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status).toBe("PENDING");
    await prisma.fnbStockWriteOffRecord.deleteMany({ where: { organizationId: org } });
    await prisma.outlet.delete({ where: { id: outletId } });
  });
  });

  it("does not read write-off rows from another tenant", async () => {
    const other = `org-other-${Date.now()}`;
    const lineId = `line-iso-${Date.now()}`;
    await runWithSatelliteTenant({ organizationId: other }, async () => {
      await prisma.fnbStockWriteOffRecord.create({
        data: {
          organizationId: other,
          ticketLineId: lineId,
          ticketId: `ticket-${Date.now()}`,
          kitchenOutletId: `out-${Date.now()}`,
          sku: "SKU-X",
          qty: 1,
          description: "Secret",
          businessDate: new Date("2026-12-30T12:00:00.000Z"),
          status: "PENDING",
        },
      });
    });
    await withOrg(async () => {
      const rows = await prisma.fnbStockWriteOffRecord.findMany({
        where: { ticketLineId: lineId },
      });
      expect(rows).toHaveLength(0);
    });
    await runWithSatelliteTenant({ organizationId: other }, async () => {
      await prisma.fnbStockWriteOffRecord.deleteMany({ where: { organizationId: other } });
    });
  });
});