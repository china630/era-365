/**
 * FnbManagerRequest — Postgres tenant isolation + pending pay guard.
 */
import { randomUUID } from "crypto";
import { runWithSatelliteTenant } from "@era/satellite-kit/tenancy/satellite-tenant-context";
import { prisma } from "@/lib/prisma";
import { FnbManagerConfirmationMethod, FnbManagerRequestStatus } from "@prisma/client";
import { hashStaffPin } from "@/lib/labor-pin";
import { getManagerRequest, createManagerRequest } from "@/lib/services/manager-request.service";
import { assertTicketHasNoPendingManagerRequests } from "@/lib/services/manager-request-guards.service";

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
});