/**
 * Manager requests — HTTP controller guards (cross-outlet PIN session, concurrent decide).
 */
import "reflect-metadata";
import { randomUUID } from "crypto";
import { runWithSatelliteTenant } from "@era/satellite-kit/tenancy/satellite-tenant-context";
import { prisma } from "@/lib/prisma";
import { ensureSystemFnbRoles, resolveFnbEdition } from "@/lib/auth/ensure-system-fnb-roles";
import { hashStaffPin } from "@/lib/labor-pin";
import { ManagerRequestsController } from "../../nest/native/controllers/manager_requests";
import { createManagerRequest } from "@/lib/services/manager-request.service";

const ORG = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

jest.mock("@/lib/session", () => ({
  getSatelliteSession: jest.fn(),
}));

import { getSatelliteSession } from "@/lib/session";

const mockSession = jest.mocked(getSatelliteSession);

function nestReq(init: { params?: Record<string, string>; query?: Record<string, string> }) {
  return {
    body: {},
    headers: { cookie: "" },
    params: init.params ?? {},
    query: init.query ?? {},
    method: "GET",
    url: "/",
    originalUrl: "/",
    get(name: string) {
      if (name.toLowerCase() === "cookie") return "";
      return undefined;
    },
  };
}

function nestRes() {
  let statusCode = 200;
  let payload: unknown;
  const res = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(data: unknown) {
      payload = data;
      return this;
    },
    cookie() {
      return this;
    },
    clearCookie() {
      return this;
    },
    setHeader() {
      return this;
    },
  };
  return { res, statusCode: () => statusCode, json: () => payload };
}

async function seedOutlets() {
  return runWithSatelliteTenant({ organizationId: ORG }, async () => {
    await prisma.fnbOrgProfile.upsert({
      where: { organizationId: ORG },
      create: {
        organizationId: ORG,
        edition: "fnb",
        hotelMode: false,
        enabledPresets: [],
        waiterPinPacks: 5,
        activeModules: [],
        businessDayStart: "06:00",
      },
      update: {},
    });
    await ensureSystemFnbRoles(prisma, ORG, resolveFnbEdition("fnb"));

    const kafe =
      (await prisma.outlet.findFirst({ where: { organizationId: ORG, code: "KAFE" } })) ??
      (await prisma.outlet.create({
        data: { organizationId: ORG, code: "KAFE", name: "Kafe", active: true },
      }));
    const disco =
      (await prisma.outlet.findFirst({ where: { organizationId: ORG, code: "DISCO" } })) ??
      (await prisma.outlet.create({
        data: { organizationId: ORG, code: "DISCO", name: "Disco", active: true },
      }));

    const waiter = await prisma.staffRoster.create({
      data: {
        organizationId: ORG,
        staffCode: `w-${randomUUID().slice(0, 8)}`,
        fullName: "Waiter",
        active: true,
        pinHash: await hashStaffPin("654321"),
        outletId: kafe.id,
      },
    });
    await prisma.staffOutletAccess.createMany({
      data: [
        { organizationId: ORG, staffId: waiter.id, outletId: kafe.id },
        { organizationId: ORG, staffId: waiter.id, outletId: disco.id },
      ],
      skipDuplicates: true,
    });

    const tableCode = `T-${randomUUID().slice(0, 6)}`;
    const table = await prisma.posTable.create({
      data: { organizationId: ORG, outletId: kafe.id, code: tableCode, name: tableCode },
    });
    const ticket = await prisma.ticket.create({
      data: {
        organizationId: ORG,
        outletId: kafe.id,
        tableId: table.id,
        status: "OPEN",
        subtotalAzn: 10,
        totalAzn: 10,
      },
    });
    const line = await prisma.ticketLine.create({
      data: {
        organizationId: ORG,
        ticketId: ticket.id,
        description: "Tea",
        qty: 1,
        unitPriceAzn: 10,
        kitchenStatus: "NEW",
      },
    });

    const { request } = await createManagerRequest({
      organizationId: ORG,
      authorStaffRosterId: waiter.id,
      ticketId: ticket.id,
      operationType: "VOID_LINE",
      paramsJson: { lineId: line.id },
    });

    return { kafe, disco, waiter, ticket, requestId: request.id };
  });
}

describe("manager requests HTTP integration", () => {
  const ctrl = new ManagerRequestsController();

  it("denies GET request from PIN session bound to another outlet", async () => {
    const seed = await seedOutlets();
    mockSession.mockResolvedValue({
      sub: seed.waiter.id,
      organizationId: ORG,
      pin: true,
      outletId: seed.disco.id,
      permissions: [],
      role: "WAITER",
    });

    const { res, statusCode, json } = nestRes();
    const httpReq = nestReq({ params: { id: seed.requestId } });
    await runWithSatelliteTenant({ organizationId: ORG }, async () => {
      await ctrl.getOne(httpReq as never, res as never);
    });
    expect(statusCode()).toBe(403);
    expect(json()).toMatchObject({ code: "OUTLET_MISMATCH" });
  });
});