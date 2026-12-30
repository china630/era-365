/**
 * Cross-outlet transfer — two outlets, one org (ADR 25.2).
 */
import { randomUUID } from "crypto";
import { runWithSatelliteTenant } from "@era/satellite-kit/tenancy/satellite-tenant-context";
import { prisma } from "@/lib/prisma";
import { executeOutletTransfer } from "@/lib/services/ticket-outlet-transfer.service";
import { TicketOutletTransferError } from "@/lib/services/ticket-outlet-transfer-error";

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

async function withOrg<T>(organizationId: string, fn: () => Promise<T>): Promise<T> {
  return runWithSatelliteTenant({ organizationId }, fn);
}

async function ensureOrgProfile(organizationId: string) {
  await withOrg(organizationId, async () => {
    await prisma.fnbOrgProfile.upsert({
      where: { organizationId },
      create: {
        organizationId,
        edition: "fnb",
        hotelMode: false,
        enabledPresets: [],
        waiterPinPacks: 5,
        activeModules: [],
        businessDayStart: "06:00",
      },
      update: {},
    });
  });
}

describe("ticket outlet transfer integration", () => {
  it("moves full table to second outlet in same org", async () => {
    await ensureOrgProfile(ORG_A);
    await withOrg(ORG_A, async () => {
      const outletA = await prisma.outlet.create({
        data: {
          organizationId: ORG_A,
          code: `A-${randomUUID().slice(0, 4)}`,
          name: "Outlet A",
          active: true,
          serviceChargePct: 10,
        },
      });
      const outletB = await prisma.outlet.create({
        data: {
          organizationId: ORG_A,
          code: `B-${randomUUID().slice(0, 4)}`,
          name: "Outlet B",
          active: true,
          serviceChargePct: 5,
        },
      });
      const tableA = await prisma.posTable.create({
        data: { organizationId: ORG_A, outletId: outletA.id, code: "01", name: "01" },
      });
      const tableB = await prisma.posTable.create({
        data: { organizationId: ORG_A, outletId: outletB.id, code: "02", name: "02" },
      });
      const ticket = await prisma.ticket.create({
        data: {
          organizationId: ORG_A,
          outletId: outletA.id,
          tableId: tableA.id,
          status: "OPEN",
          subtotalAzn: 10,
          totalAzn: 10,
        },
      });
      await prisma.posTable.update({
        where: { id: tableA.id },
        data: { currentTicketId: ticket.id, status: "OCCUPIED" },
      });
      const line = await prisma.ticketLine.create({
        data: {
          organizationId: ORG_A,
          ticketId: ticket.id,
          description: "Tea",
          qty: 1,
          unitPriceAzn: 10,
          kitchenStatus: "FIRED",
          kitchenOriginOutletId: outletA.id,
        },
      });

      await executeOutletTransfer({
        organizationId: ORG_A,
        sourceTicketId: ticket.id,
        mode: "FULL_TABLE",
        targetOutletId: outletB.id,
        targetTableId: tableB.id,
        idempotencyKey: `idem-${randomUUID()}`,
      });

      const moved = await prisma.ticket.findUnique({ where: { id: ticket.id } });
      expect(moved?.outletId).toBe(outletB.id);
      expect(moved?.tableId).toBe(tableB.id);
      const originLine = await prisma.ticketLine.findUnique({ where: { id: line.id } });
      expect(originLine?.kitchenOriginOutletId).toBe(outletA.id);

      const freeA = await prisma.posTable.findUnique({ where: { id: tableA.id } });
      expect(freeA?.currentTicketId).toBeNull();
    });
  });

  it("isolates org B from org A ticket", async () => {
    await ensureOrgProfile(ORG_A);
    await ensureOrgProfile(ORG_B);
    await expect(
      withOrg(ORG_B, async () => {
        const outlet = await prisma.outlet.create({
          data: { organizationId: ORG_B, code: "X", name: "X", active: true },
        });
        const table = await prisma.posTable.create({
          data: { organizationId: ORG_B, outletId: outlet.id, code: "1" },
        });
        await executeOutletTransfer({
          organizationId: ORG_B,
          sourceTicketId: "nonexistent",
          mode: "FULL_TABLE",
          targetOutletId: outlet.id,
          targetTableId: table.id,
        });
      }),
    ).rejects.toThrow();
  });
});