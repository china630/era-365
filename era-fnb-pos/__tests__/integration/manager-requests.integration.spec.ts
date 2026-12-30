/**
 * FnbManagerRequest — Postgres tenant isolation + pending pay guard.
 */
import { randomUUID } from "crypto";
import { runWithSatelliteTenant } from "@era/satellite-kit/tenancy/satellite-tenant-context";
import { prisma } from "@/lib/prisma";
import { FnbManagerConfirmationMethod, FnbManagerRequestStatus } from "@prisma/client";
import { hashStaffPin } from "@/lib/labor-pin";
import {
  decideManagerRequest,
  getManagerRequest,
  createManagerRequest,
  ManagerRequestServiceError,
} from "@/lib/services/manager-request.service";
import { assertTicketHasNoPendingManagerRequests } from "@/lib/services/manager-request-guards.service";
import { listManagerRequestHistoryForTicket } from "@/lib/services/manager-request-ticket-history.service";

const ORG_A = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const ORG_B = "ffffffff-ffff-4fff-8fff-ffffffffffff";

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

describe("manager requests integration", () => {
  it("isolates getManagerRequest by organization", async () => {
    await ensureOrgProfile(ORG_A);
    await ensureOrgProfile(ORG_B);

    const { request: created } = await withOrg(ORG_A, async () => {
      const outletA = await prisma.outlet.create({
        data: { organizationId: ORG_A, code: `MR-${randomUUID().slice(0, 6)}`, name: "A", active: true },
      });
      const authorA = await prisma.staffRoster.create({
        data: {
          organizationId: ORG_A,
          staffCode: `w-${randomUUID().slice(0, 8)}`,
          fullName: "Waiter A",
          active: true,
          pinHash: await hashStaffPin("123456"),
        },
      });
      const tableA = await prisma.posTable.create({
        data: {
          organizationId: ORG_A,
          outletId: outletA.id,
          code: "T1",
          name: "T1",
        },
      });
      const ticketA = await prisma.ticket.create({
        data: {
          organizationId: ORG_A,
          outletId: outletA.id,
          tableId: tableA.id,
          status: "OPEN",
        },
      });

      return createManagerRequest({
        organizationId: ORG_A,
        authorStaffRosterId: authorA.id,
        ticketId: ticketA.id,
        operationType: "VOID_LINE",
        paramsJson: { lineId: "line-placeholder" },
      });
    });

    const inA = await withOrg(ORG_A, async () => getManagerRequest(ORG_A, created.id));
    expect(inA?.id).toBe(created.id);

    const inB = await withOrg(ORG_B, async () => getManagerRequest(ORG_B, created.id));
    expect(inB).toBeNull();
  });

  it("blocks payment guard when any pending request exists on ticket", async () => {
    await ensureOrgProfile(ORG_A);

    await withOrg(ORG_A, async () => {
      const outlet = await prisma.outlet.create({
        data: { organizationId: ORG_A, code: `PAY-${randomUUID().slice(0, 6)}`, name: "P", active: true },
      });
      const ticket = await prisma.ticket.create({
        data: {
          organizationId: ORG_A,
          outletId: outlet.id,
          status: "OPEN",
        },
      });
      const author = await prisma.staffRoster.create({
        data: {
          organizationId: ORG_A,
          staffCode: `a-${randomUUID().slice(0, 8)}`,
          fullName: "Author",
          active: true,
          pinHash: await hashStaffPin("123456"),
        },
      });
      await prisma.fnbManagerRequest.create({
        data: {
          organizationId: ORG_A,
          sourceOutletId: outlet.id,
          targetOutletId: outlet.id,
          ticketId: ticket.id,
          operationType: "IKRAM",
          paramsJson: { lineId: "l1" },
          snapshotJson: {},
          authorStaffRosterId: author.id,
          status: FnbManagerRequestStatus.PENDING,
          expiresAt: new Date(Date.now() + 3600_000),
          confirmationMethod: FnbManagerConfirmationMethod.QUEUE,
        },
      });

      await expect(assertTicketHasNoPendingManagerRequests(ORG_A, ticket.id)).rejects.toMatchObject({
        code: "MANAGER_REQUEST_PENDING",
      });
    });
  });

  it("rolls back approval when execute fails inside the decide transaction", async () => {
    await ensureOrgProfile(ORG_A);

    await withOrg(ORG_A, async () => {
      const outlet = await prisma.outlet.create({
        data: { organizationId: ORG_A, code: `RB-${randomUUID().slice(0, 6)}`, name: "RB", active: true },
      });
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
      const table = await prisma.posTable.create({
        data: { organizationId: ORG_A, outletId: outlet.id, code: "T1", name: "T1" },
      });
      const ticket = await prisma.ticket.create({
        data: {
          organizationId: ORG_A,
          outletId: outlet.id,
          tableId: table.id,
          status: "OPEN",
          subtotalAzn: 10,
          totalAzn: 10,
        },
      });
      const line = await prisma.ticketLine.create({
        data: {
          organizationId: ORG_A,
          ticketId: ticket.id,
          description: "Tea",
          qty: 1,
          unitPriceAzn: 10,
          kitchenStatus: "NEW",
        },
      });

      const { request } = await createManagerRequest({
        organizationId: ORG_A,
        authorStaffRosterId: author.id,
        ticketId: ticket.id,
        operationType: "IKRAM",
        paramsJson: { lineId: line.id, qty: 99 },
      });

      await expect(
        decideManagerRequest({
          organizationId: ORG_A,
          requestId: request.id,
          deciderStaffRosterId: manager.id,
          deciderStaffCode: manager.staffCode,
          approve: true,
        }),
      ).rejects.toThrow();

      const row = await prisma.fnbManagerRequest.findUnique({ where: { id: request.id } });
      expect(row?.status).toBe(FnbManagerRequestStatus.PENDING);
      expect(row?.decidedAt).toBeNull();

      const refreshed = await prisma.ticketLine.findUnique({ where: { id: line.id } });
      expect(refreshed?.lineOp).toBe("NONE");
      expect(refreshed?.qty).toBe(1);
    });
  });

  it("approves IKRAM via decide transaction", async () => {
    await ensureOrgProfile(ORG_A);

    await withOrg(ORG_A, async () => {
      const outlet = await prisma.outlet.create({
        data: { organizationId: ORG_A, code: `IK-${randomUUID().slice(0, 6)}`, name: "IK", active: true },
      });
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
      const table = await prisma.posTable.create({
        data: { organizationId: ORG_A, outletId: outlet.id, code: "T1", name: "T1" },
      });
      const ticket = await prisma.ticket.create({
        data: {
          organizationId: ORG_A,
          outletId: outlet.id,
          tableId: table.id,
          status: "OPEN",
          subtotalAzn: 10,
          totalAzn: 10,
        },
      });
      const line = await prisma.ticketLine.create({
        data: {
          organizationId: ORG_A,
          ticketId: ticket.id,
          description: "Tea",
          qty: 1,
          unitPriceAzn: 10,
          kitchenStatus: "NEW",
        },
      });

      const { request } = await createManagerRequest({
        organizationId: ORG_A,
        authorStaffRosterId: author.id,
        ticketId: ticket.id,
        operationType: "IKRAM",
        paramsJson: { lineId: line.id, qty: 1 },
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
      const refreshed = await prisma.ticketLine.findUnique({ where: { id: line.id } });
      expect(refreshed?.lineOp).toBe("IKRAM");
    });
  });

  it("concurrent approve: exactly one decision wins", async () => {
    await ensureOrgProfile(ORG_A);

    await withOrg(ORG_A, async () => {
      const outlet = await prisma.outlet.create({
        data: { organizationId: ORG_A, code: `CC-${randomUUID().slice(0, 6)}`, name: "CC", active: true },
      });
      const author = await prisma.staffRoster.create({
        data: {
          organizationId: ORG_A,
          staffCode: `w-${randomUUID().slice(0, 8)}`,
          fullName: "Waiter",
          active: true,
          pinHash: await hashStaffPin("123456"),
        },
      });
      const mgr1 = await prisma.staffRoster.create({
        data: {
          organizationId: ORG_A,
          staffCode: `m1-${randomUUID().slice(0, 6)}`,
          fullName: "Mgr1",
          active: true,
          pinHash: await hashStaffPin("111111"),
        },
      });
      const mgr2 = await prisma.staffRoster.create({
        data: {
          organizationId: ORG_A,
          staffCode: `m2-${randomUUID().slice(0, 6)}`,
          fullName: "Mgr2",
          active: true,
          pinHash: await hashStaffPin("222222"),
        },
      });
      const table = await prisma.posTable.create({
        data: { organizationId: ORG_A, outletId: outlet.id, code: "T1", name: "T1" },
      });
      const ticket = await prisma.ticket.create({
        data: {
          organizationId: ORG_A,
          outletId: outlet.id,
          tableId: table.id,
          status: "OPEN",
          subtotalAzn: 10,
          totalAzn: 10,
        },
      });
      const line = await prisma.ticketLine.create({
        data: {
          organizationId: ORG_A,
          ticketId: ticket.id,
          description: "Tea",
          qty: 1,
          unitPriceAzn: 10,
          kitchenStatus: "NEW",
        },
      });

      const { request } = await createManagerRequest({
        organizationId: ORG_A,
        authorStaffRosterId: author.id,
        ticketId: ticket.id,
        operationType: "VOID_LINE",
        paramsJson: { lineId: line.id },
      });

      const results = await Promise.allSettled([
        decideManagerRequest({
          organizationId: ORG_A,
          requestId: request.id,
          deciderStaffRosterId: mgr1.id,
          deciderStaffCode: mgr1.staffCode,
          approve: true,
        }),
        decideManagerRequest({
          organizationId: ORG_A,
          requestId: request.id,
          deciderStaffRosterId: mgr2.id,
          deciderStaffCode: mgr2.staffCode,
          approve: true,
        }),
      ]);

      const fulfilled = results.filter((r) => r.status === "fulfilled");
      const rejected = results.filter((r) => r.status === "rejected");
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      const fail = rejected[0] as PromiseRejectedResult;
      expect((fail.reason as ManagerRequestServiceError).code).toBe("REQUEST_ALREADY_DECIDED");

      const row = await prisma.fnbManagerRequest.findUnique({ where: { id: request.id } });
      expect(row?.status).toBe(FnbManagerRequestStatus.APPROVED);
      const voided = await prisma.ticketLine.findUnique({ where: { id: line.id } });
      expect(voided?.kitchenStatus).toBe("VOID");
    });
  });

  it("exposes decided queue rows for period check card history", async () => {
    await ensureOrgProfile(ORG_A);

    await withOrg(ORG_A, async () => {
      const outlet = await prisma.outlet.create({
        data: { organizationId: ORG_A, code: `H-${randomUUID().slice(0, 6)}`, name: "H", active: true },
      });
      const author = await prisma.staffRoster.create({
        data: {
          organizationId: ORG_A,
          staffCode: `wa-${randomUUID().slice(0, 6)}`,
          fullName: "Waiter H",
          active: true,
          pinHash: await hashStaffPin("123456"),
        },
      });
      const manager = await prisma.staffRoster.create({
        data: {
          organizationId: ORG_A,
          staffCode: `mh-${randomUUID().slice(0, 6)}`,
          fullName: "Manager H",
          active: true,
          pinHash: await hashStaffPin("654321"),
        },
      });
      const ticket = await prisma.ticket.create({
        data: {
          organizationId: ORG_A,
          outletId: outlet.id,
          status: "OPEN",
          subtotalAzn: 5,
          totalAzn: 5,
        },
      });

      const { request } = await createManagerRequest({
        organizationId: ORG_A,
        authorStaffRosterId: author.id,
        ticketId: ticket.id,
        operationType: "DISCOUNT",
        paramsJson: { discountPercent: 10 },
      });

      await decideManagerRequest({
        organizationId: ORG_A,
        requestId: request.id,
        deciderStaffRosterId: manager.id,
        deciderStaffCode: manager.staffCode,
        approve: false,
        comment: "Not today",
      });

      const history = await listManagerRequestHistoryForTicket(ORG_A, ticket.id);
      expect(history).toHaveLength(1);
      expect(history[0]?.status).toBe(FnbManagerRequestStatus.REJECTED);
      expect(history[0]?.authorLabel).toBe("Waiter H");
      expect(history[0]?.decidedByLabel).toBe("Manager H");
      expect(history[0]?.decisionComment).toBe("Not today");
    });
  });
});