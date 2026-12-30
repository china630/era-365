/**
 * Cross-outlet transfer — two outlets, one org (ADR 25.2 / spec §22).
 */
import { randomUUID } from "crypto";
import { runWithSatelliteTenant } from "@era/satellite-kit/tenancy/satellite-tenant-context";
import { prisma } from "@/lib/prisma";
import {
  executeOutletTransfer,
  listTransferTargetOutlets,
  listTransferTargetTables,
  previewOutletTransfer,
} from "@/lib/services/ticket-outlet-transfer.service";
import { TicketOutletTransferError } from "@/lib/services/ticket-outlet-transfer-error";
import {
  createManagerRequest,
  decideManagerRequest,
} from "@/lib/services/manager-request.service";
import { FnbManagerRequestStatus } from "@prisma/client";
import { hashStaffPin } from "@/lib/labor-pin";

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

async function seedOutlets(organizationId: string, suffix: string) {
  return withOrg(organizationId, async () => {
    const outletA = await prisma.outlet.create({
      data: {
        organizationId,
        code: `A-${suffix}`,
        name: `Outlet A ${suffix}`,
        active: true,
        serviceChargePct: 10,
      },
    });
    const outletB = await prisma.outlet.create({
      data: {
        organizationId,
        code: `B-${suffix}`,
        name: `Outlet B ${suffix}`,
        active: true,
        serviceChargePct: 5,
      },
    });
    const tableA = await prisma.posTable.create({
      data: { organizationId, outletId: outletA.id, code: "01", name: "01" },
    });
    const tableB = await prisma.posTable.create({
      data: { organizationId, outletId: outletB.id, code: "02", name: "02" },
    });
    return { outletA, outletB, tableA, tableB };
  });
}

describe("ticket outlet transfer integration", () => {
  it("moves full table to second outlet in same org", async () => {
    await ensureOrgProfile(ORG_A);
    const suffix = randomUUID().slice(0, 6);
    const { outletA, outletB, tableA, tableB } = await seedOutlets(ORG_A, suffix);

    await withOrg(ORG_A, async () => {
      const ticket = await prisma.ticket.create({
        data: {
          organizationId: ORG_A,
          outletId: outletA.id,
          tableId: tableA.id,
          status: "OPEN",
          subtotalAzn: 10,
          totalAzn: 11,
          serviceAzn: 1,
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

      const idem = `idem-${randomUUID()}`;
      await executeOutletTransfer({
        organizationId: ORG_A,
        sourceTicketId: ticket.id,
        mode: "FULL_TABLE",
        targetOutletId: outletB.id,
        targetTableId: tableB.id,
        idempotencyKey: idem,
      });

      const moved = await prisma.ticket.findUnique({ where: { id: ticket.id } });
      expect(moved?.outletId).toBe(outletB.id);
      expect(moved?.tableId).toBe(tableB.id);
      expect(moved?.shiftId).toBeTruthy();
      const originLine = await prisma.ticketLine.findUnique({ where: { id: line.id } });
      expect(originLine?.kitchenOriginOutletId).toBe(outletA.id);

      const freeA = await prisma.posTable.findUnique({ where: { id: tableA.id } });
      expect(freeA?.currentTicketId).toBeNull();

      const notifs = await prisma.fnbWaiterNotification.count({
        where: { organizationId: ORG_A, kind: "OUTLET_TRANSFER", ticketId: ticket.id },
      });
      expect(notifs).toBe(2);

      const again = await executeOutletTransfer({
        organizationId: ORG_A,
        sourceTicketId: ticket.id,
        mode: "FULL_TABLE",
        targetOutletId: outletB.id,
        targetTableId: tableB.id,
        idempotencyKey: idem,
      });
      expect(again.ticketId).toBe(ticket.id);
    });
  });

  it("transfers selected lines and opens target shift", async () => {
    await ensureOrgProfile(ORG_A);
    const suffix = randomUUID().slice(0, 6);
    const { outletA, outletB, tableA, tableB } = await seedOutlets(ORG_A, suffix);

    await withOrg(ORG_A, async () => {
      const source = await prisma.ticket.create({
        data: {
          organizationId: ORG_A,
          outletId: outletA.id,
          tableId: tableA.id,
          status: "OPEN",
          subtotalAzn: 20,
          totalAzn: 20,
        },
      });
      const line1 = await prisma.ticketLine.create({
        data: {
          organizationId: ORG_A,
          ticketId: source.id,
          description: "A",
          qty: 1,
          unitPriceAzn: 10,
          kitchenStatus: "NEW",
        },
      });
      await prisma.ticketLine.create({
        data: {
          organizationId: ORG_A,
          ticketId: source.id,
          description: "B",
          qty: 1,
          unitPriceAzn: 10,
          kitchenStatus: "NEW",
        },
      });

      const result = await executeOutletTransfer({
        organizationId: ORG_A,
        sourceTicketId: source.id,
        mode: "LINES",
        targetOutletId: outletB.id,
        targetTableId: tableB.id,
        lineIds: [line1.id],
      });

      const targetId = result.targetTicketId as string;
      const target = await prisma.ticket.findUnique({ where: { id: targetId } });
      expect(target?.outletId).toBe(outletB.id);
      const moved = await prisma.ticketLine.findUnique({ where: { id: line1.id } });
      expect(moved?.ticketId).toBe(targetId);
      expect(moved?.movedFromTicketId).toBe(source.id);
    });
  });

  it("merges source into open target at another outlet", async () => {
    await ensureOrgProfile(ORG_A);
    const suffix = randomUUID().slice(0, 6);
    const { outletA, outletB, tableA, tableB } = await seedOutlets(ORG_A, suffix);

    await withOrg(ORG_A, async () => {
      const target = await prisma.ticket.create({
        data: {
          organizationId: ORG_A,
          outletId: outletB.id,
          tableId: tableB.id,
          status: "OPEN",
          subtotalAzn: 5,
          totalAzn: 5,
          tipAzn: 1,
        },
      });
      await prisma.posTable.update({
        where: { id: tableB.id },
        data: { currentTicketId: target.id, status: "OCCUPIED" },
      });
      const source = await prisma.ticket.create({
        data: {
          organizationId: ORG_A,
          outletId: outletA.id,
          tableId: tableA.id,
          status: "OPEN",
          subtotalAzn: 10,
          totalAzn: 10,
          tipAzn: 2,
        },
      });
      await prisma.ticketLine.create({
        data: {
          organizationId: ORG_A,
          ticketId: source.id,
          description: "Soup",
          qty: 1,
          unitPriceAzn: 10,
          kitchenStatus: "FIRED",
          kitchenOriginOutletId: outletA.id,
        },
      });

      await executeOutletTransfer({
        organizationId: ORG_A,
        sourceTicketId: source.id,
        mode: "MERGE",
        targetOutletId: outletB.id,
        targetTicketId: target.id,
      });

      const merged = await prisma.ticket.findUnique({ where: { id: source.id } });
      expect(merged?.status).toBe("CLOSED");
      expect(merged?.mergedIntoTicketId).toBe(target.id);
      const kept = await prisma.ticket.findUnique({ where: { id: target.id } });
      expect(Number(kept?.tipAzn)).toBe(3);
    });
  });

  it("blocks transfer when payment exists", async () => {
    await ensureOrgProfile(ORG_A);
    const suffix = randomUUID().slice(0, 6);
    const { outletA, outletB, tableA, tableB } = await seedOutlets(ORG_A, suffix);

    await withOrg(ORG_A, async () => {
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
      await prisma.ticketPayment.create({
        data: {
          organizationId: ORG_A,
          ticketId: ticket.id,
          method: "CASH",
          amount: 5,
          amountAzn: 5,
          status: "APPROVED",
        },
      });

      await expect(
        executeOutletTransfer({
          organizationId: ORG_A,
          sourceTicketId: ticket.id,
          mode: "FULL_TABLE",
          targetOutletId: outletB.id,
          targetTableId: tableB.id,
        }),
      ).rejects.toMatchObject({ code: "PAYMENT_OR_FISCAL" });
    });
  });

  it("rejects transfer when target outlet shift is stale", async () => {
    await ensureOrgProfile(ORG_A);
    const suffix = randomUUID().slice(0, 6);
    const { outletA, outletB, tableA, tableB } = await seedOutlets(ORG_A, suffix);

    await withOrg(ORG_A, async () => {
      const staleOpened = new Date();
      staleOpened.setDate(staleOpened.getDate() - 3);
      await prisma.posShift.create({
        data: {
          organizationId: ORG_A,
          outletId: outletB.id,
          status: "OPEN",
          openedAt: staleOpened,
          openingCash: 0,
        },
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
      await prisma.ticketLine.create({
        data: {
          organizationId: ORG_A,
          ticketId: ticket.id,
          description: "Tea",
          qty: 1,
          unitPriceAzn: 10,
          kitchenStatus: "NEW",
        },
      });

      await expect(
        executeOutletTransfer({
          organizationId: ORG_A,
          sourceTicketId: ticket.id,
          mode: "FULL_TABLE",
          targetOutletId: outletB.id,
          targetTableId: tableB.id,
        }),
      ).rejects.toMatchObject({ code: "TARGET_SHIFT_STALE" });
    });
  });

  it("blocks outlet pair with different propertyCode", async () => {
    await ensureOrgProfile(ORG_A);
    await withOrg(ORG_A, async () => {
      const outletA = await prisma.outlet.create({
        data: {
          organizationId: ORG_A,
          code: `P1-${randomUUID().slice(0, 4)}`,
          name: "P1",
          active: true,
          propertyCode: "LE-A",
        },
      });
      const outletB = await prisma.outlet.create({
        data: {
          organizationId: ORG_A,
          code: `P2-${randomUUID().slice(0, 4)}`,
          name: "P2",
          active: true,
          propertyCode: "LE-B",
        },
      });
      const list = await listTransferTargetOutlets(ORG_A, outletA.id);
      expect(list.some((o) => o.id === outletB.id)).toBe(false);
    });
  });

  it("lists foreign open tickets without switching session outlet", async () => {
    await ensureOrgProfile(ORG_A);
    const suffix = randomUUID().slice(0, 6);
    const { outletA, outletB, tableB } = await seedOutlets(ORG_A, suffix);
    await withOrg(ORG_A, async () => {
      const target = await prisma.ticket.create({
        data: {
          organizationId: ORG_A,
          outletId: outletB.id,
          tableId: tableB.id,
          status: "OPEN",
          subtotalAzn: 1,
          totalAzn: 1,
        },
      });
      const data = await listTransferTargetTables(ORG_A, outletB.id, outletA.id);
      expect(data.openTickets.some((t) => t.id === target.id)).toBe(true);
    });
  });

  it("preview returns service recalculation for target outlet", async () => {
    await ensureOrgProfile(ORG_A);
    const suffix = randomUUID().slice(0, 6);
    const { outletA, outletB, tableA, tableB } = await seedOutlets(ORG_A, suffix);
    await withOrg(ORG_A, async () => {
      const ticket = await prisma.ticket.create({
        data: {
          organizationId: ORG_A,
          outletId: outletA.id,
          tableId: tableA.id,
          status: "OPEN",
          subtotalAzn: 100,
          totalAzn: 110,
          serviceAzn: 10,
        },
      });
      await prisma.ticketLine.create({
        data: {
          organizationId: ORG_A,
          ticketId: ticket.id,
          description: "Main",
          qty: 1,
          unitPriceAzn: 100,
          kitchenStatus: "NEW",
        },
      });
      const preview = await previewOutletTransfer({
        organizationId: ORG_A,
        sourceTicketId: ticket.id,
        mode: "FULL_TABLE",
        targetOutletId: outletB.id,
        targetTableId: tableB.id,
      });
      expect(preview.serviceAfterAzn).toBe(5);
      expect(preview.targetOutletId).toBe(outletB.id);
    });
  });

  it("approves manager TRANSFER_OUTLET_TABLE request", async () => {
    await ensureOrgProfile(ORG_A);
    const suffix = randomUUID().slice(0, 6);
    const { outletA, outletB, tableA, tableB } = await seedOutlets(ORG_A, suffix);

    await withOrg(ORG_A, async () => {
      const author = await prisma.staffRoster.create({
        data: {
          organizationId: ORG_A,
          staffCode: `w-${randomUUID().slice(0, 8)}`,
          fullName: "Waiter",
          active: true,
          pinHash: await hashStaffPin("123456"),
        },
      });
      const manager = await prisma.staffRoster.create({
        data: {
          organizationId: ORG_A,
          staffCode: `m-${randomUUID().slice(0, 8)}`,
          fullName: "Manager",
          active: true,
          pinHash: await hashStaffPin("654321"),
        },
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
      await prisma.ticketLine.create({
        data: {
          organizationId: ORG_A,
          ticketId: ticket.id,
          description: "Item",
          qty: 1,
          unitPriceAzn: 10,
          kitchenStatus: "NEW",
        },
      });

      const { request } = await createManagerRequest({
        organizationId: ORG_A,
        authorStaffRosterId: author.id,
        ticketId: ticket.id,
        operationType: "TRANSFER_OUTLET_TABLE",
        paramsJson: { targetOutletId: outletB.id, targetTableId: tableB.id },
      });

      await decideManagerRequest({
        organizationId: ORG_A,
        requestId: request.id,
        deciderStaffRosterId: manager.id,
        deciderStaffCode: manager.staffCode,
        approve: true,
      });

      const row = await prisma.fnbManagerRequest.findUnique({ where: { id: request.id } });
      expect(row?.status).toBe(FnbManagerRequestStatus.APPROVED);
      const moved = await prisma.ticket.findUnique({ where: { id: ticket.id } });
      expect(moved?.outletId).toBe(outletB.id);
    });
  });

  it("isolates org B from org A ticket", async () => {
    await ensureOrgProfile(ORG_A);
    await ensureOrgProfile(ORG_B);
    await expect(
      withOrg(ORG_B, async () => {
        const outlet = await prisma.outlet.create({
          data: {
            organizationId: ORG_B,
            code: `X-${randomUUID().slice(0, 6)}`,
            name: "X",
            active: true,
          },
        });
        const table = await prisma.posTable.create({
          data: { organizationId: ORG_B, outletId: outlet.id, code: "1", name: "1" },
        });
        await executeOutletTransfer({
          organizationId: ORG_B,
          sourceTicketId: "nonexistent",
          mode: "FULL_TABLE",
          targetOutletId: outlet.id,
          targetTableId: table.id,
        });
      }),
    ).rejects.toThrow(TicketOutletTransferError);
  });
});