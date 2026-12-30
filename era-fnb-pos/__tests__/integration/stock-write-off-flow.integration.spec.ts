/** @jest-environment node */
import http from "node:http";
import { runWithSatelliteTenant } from "@era/satellite-kit/tenancy/satellite-tenant-context";
import { prisma } from "@/lib/prisma";

const resolveTimingMock = jest.fn().mockResolvedValue("IMMEDIATE");
jest.mock("@/lib/stock-write-off/stock-write-off-timing.service", () => ({
  resolveFnbStockWriteOffTiming: (...args: unknown[]) => resolveTimingMock(...args),
}));

jest.mock("@/lib/fnb-org-profile", () => ({
  getFnbOrgProfile: jest.fn().mockResolvedValue({ hotelMode: true, businessDayStart: "06:00" }),
}));

import { postStockWriteOffRecord } from "@/lib/stock-write-off/stock-write-off-post.service";
import { executeNightAuditStockPost } from "@/lib/stock-write-off/stock-write-off-night-audit.service";

jest.mock("@/lib/fnb-settings", () => ({
  getFnbSetting: jest.fn(async (key: string) =>
    key === "stock.externalWarehouseUrl" ? process.env.__TEST_WAREHOUSE_URL ?? "" : null,
  ),
}));

jest.mock("@/lib/dispatch-satellite-event", () => ({
  dispatchSatelliteEvent: jest.fn().mockResolvedValue(undefined),
}));

describe("stock write-off end-to-end (warehouse receiver)", () => {
  const org = `org-flow-${Date.now()}`;
  const withOrg = <T>(fn: () => Promise<T>) => runWithSatelliteTenant({ organizationId: org }, fn);

  let server: http.Server;
  let received: unknown[];

  beforeAll((done) => {
    received = [];
    server = http.createServer((req, res) => {
      let body = "";
      req.on("data", (c) => {
        body += c;
      });
      req.on("end", () => {
        received.push(JSON.parse(body || "{}"));
        res.writeHead(200);
        res.end("ok");
      });
    });
    server.listen(0, "127.0.0.1", () => done());
  });

  afterAll((done) => {
    server.close(() => done());
  });

  it("posts to external warehouse and marks POSTED_LOCAL", async () => {
    const addr = server.address();
    if (!addr || typeof addr === "string") throw new Error("no port");
    process.env.__TEST_WAREHOUSE_URL = `http://127.0.0.1:${addr.port}/wh`;

    await withOrg(async () => {
      const outletId = `out-${Date.now()}`;
      await prisma.outlet.create({
        data: {
          id: outletId,
          organizationId: org,
          code: `WH${Date.now()}`,
          name: "Warehouse test",
        },
      });
      const record = await prisma.fnbStockWriteOffRecord.create({
        data: {
          organizationId: org,
          ticketLineId: `line-${Date.now()}`,
          ticketId: `ticket-${Date.now()}`,
          kitchenOutletId: outletId,
          sku: "SKU-WH",
          qty: 1,
          description: "Tea",
          businessDate: new Date("2026-12-30T12:00:00.000Z"),
          status: "PENDING",
        },
      });

      const outcome = await postStockWriteOffRecord(record, { id: outletId, code: "WH1" });
      expect(outcome).toBe("POSTED_LOCAL");
      expect(received.length).toBeGreaterThan(0);
      expect(received[0]).toEqual(
        expect.objectContaining({ sku: "SKU-WH", ticketLineId: record.ticketLineId }),
      );

      await prisma.fnbStockWriteOffRecord.delete({ where: { id: record.id } });
      await prisma.outlet.delete({ where: { id: outletId } });
    });
  });

  it("night audit batch marks hotelMode rows POSTED without warehouse", async () => {
    resolveTimingMock.mockResolvedValueOnce("NIGHT_AUDIT");
    await withOrg(async () => {
      const outletId = `out2-${Date.now()}`;
      await prisma.outlet.create({
        data: {
          id: outletId,
          organizationId: org,
          code: `NA${Date.now()}`,
          name: "Hotel NA",
        },
      });
      const lineId = `line-na-${Date.now()}`;
      await prisma.fnbStockWriteOffRecord.create({
        data: {
          organizationId: org,
          ticketLineId: lineId,
          ticketId: `ticket-na-${Date.now()}`,
          kitchenOutletId: outletId,
          sku: "SKU-NA",
          qty: 2,
          description: "Dish",
          businessDate: new Date("2026-12-30T12:00:00.000Z"),
          status: "PENDING",
        },
      });

      const result = await executeNightAuditStockPost({
        organizationId: org,
        businessDate: "2026-12-30",
        runId: "run-1",
      });
      expect(result.postedCount).toBe(1);
      const row = await prisma.fnbStockWriteOffRecord.findFirst({
        where: { organizationId: org, ticketLineId: lineId },
      });
      expect(row?.status).toBe("POSTED");

      await prisma.fnbStockWriteOffRecord.deleteMany({ where: { organizationId: org } });
      await prisma.outlet.delete({ where: { id: outletId } });
    });
  });
});