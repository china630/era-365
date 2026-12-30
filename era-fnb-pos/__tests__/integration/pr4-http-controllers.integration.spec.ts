/**
 * PR4 HTTP controllers on real Postgres (session mocked).
 */
import "reflect-metadata";
import { randomUUID } from "crypto";
import type { Request, Response } from "express";
import { clearProcessOrganizationBind } from "@era/satellite-kit/tenancy/organization-bind-runtime";
import {
  runInSatelliteTenant,
  runWithSatelliteTenant,
} from "@era/satellite-kit/tenancy/satellite-tenant-context";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { HOTEL_READ_IN_HOUSE } from "@/lib/auth/read-permission-sets";
import { requestOrganizationId } from "@/lib/request-organization";
import { getSatelliteSession } from "@/lib/session";
import { ChecksPeriodController } from "../../nest/native/controllers/checks_period";
import { OutletsIdController } from "../../nest/native/controllers/outlets__id";
import { PrintJobsController } from "../../nest/native/controllers/print_jobs";
import { InHouseController } from "../../nest/native/controllers/in-house";

jest.mock("@/lib/request-organization", () => ({
  requestOrganizationId: jest.fn(),
}));

jest.mock("@/lib/session", () => ({
  getSatelliteSession: jest.fn(),
}));

jest.mock("@/lib/fnb-org-profile", () => ({
  getFnbOrgProfile: async () => ({ businessDayStart: "05:00" }),
}));

jest.mock("@/lib/fnb-module-gate", () => {
  const actual = jest.requireActual<typeof import("@/lib/fnb-module-gate")>("@/lib/fnb-module-gate");
  return {
    ...actual,
    assertHotelFnbFeature: jest.fn(async () => undefined),
  };
});

jest.mock("@/lib/pms-bridge-client", () => ({
  listInHouseGuests: jest.fn(async () => [
    {
      reservationId: "00000000-0000-4000-8000-000000000301",
      roomNumber: "101",
      guestName: "Test",
      allowRoomCharge: true,
      creditLimit: 100,
      denyReason: null,
    },
  ]),
  listInHouseGuestsWithStatus: jest.fn(async () => ({ status: "unavailable" as const })),
}));

import { listInHouseGuests, listInHouseGuestsWithStatus } from "@/lib/pms-bridge-client";

const mockOrgId = jest.mocked(requestOrganizationId);
const mockSession = jest.mocked(getSatelliteSession);

function staffSession(
  organizationId: string,
  permissions: string[],
  extra?: Partial<SatelliteStaffSessionPayload>,
): SatelliteStaffSessionPayload {
  return {
    organizationId,
    agencyId: organizationId,
    staffId: randomUUID(),
    sub: randomUUID(),
    login: "integration-staff",
    role: "FB_MANAGER",
    permissions,
    pin: false,
    ...extra,
  } as SatelliteStaffSessionPayload;
}

function nestReq(init: {
  method?: string;
  url: string;
  params?: Record<string, string>;
  body?: unknown;
  cookies?: Record<string, string>;
  query?: Record<string, string>;
}) {
  const cookieParts = Object.entries(init.cookies ?? {}).map(
    ([k, v]) => `${k}=${encodeURIComponent(v)}`,
  );
  const cookieHeader = cookieParts.join("; ");
  return {
    method: init.method ?? "GET",
    url: init.url,
    originalUrl: init.url,
    params: init.params ?? {},
    body: init.body,
    query: init.query ?? {},
    headers: { cookie: cookieHeader },
    get(name: string) {
      const key = name.toLowerCase();
      if (key === "cookie") return cookieHeader;
      return undefined;
    },
  } as unknown as Request;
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
  return {
    res: res as unknown as Response,
    statusCode: () => statusCode,
    json: () => payload,
  };
}

async function ensureOrgProfile(organizationId: string) {
  mockOrgId.mockReturnValue(organizationId);
  await prisma.fnbOrgProfile.upsert({
    where: { organizationId },
    create: {
      organizationId,
      edition: "fnb",
      hotelMode: true,
      enabledPresets: [],
      waiterPinPacks: 1,
      activeModules: [],
    },
    update: {},
  });
}

async function seedOutlet(organizationId: string, code: string, slug?: string | null) {
  await ensureOrgProfile(organizationId);
  return prisma.outlet.create({
    data: {
      organizationId,
      code,
      name: `Outlet ${code}`,
      capTill: true,
      ...(slug !== undefined ? { publicSlug: slug } : {}),
    },
  });
}

describe("pr4 HTTP controllers", () => {
  const checks = new ChecksPeriodController();
  const outlets = new OutletsIdController();
  const printJobs = new PrintJobsController();
  const inHouse = new InHouseController();

  beforeEach(() => {
    jest.clearAllMocks();
    clearProcessOrganizationBind();
  });

  afterEach(() => {
    clearProcessOrganizationBind();
  });

  it("denies checks period without sales permission", async () => {
    const organizationId = randomUUID();
    await runInSatelliteTenant(organizationId, () => ensureOrgProfile(organizationId));
    mockOrgId.mockReturnValue(organizationId);
    const session = staffSession(organizationId, []);
    mockSession.mockResolvedValue(session);
    const { res, statusCode, json } = nestRes();
    await checks.getPeriod(nestReq({ url: "/api/checks/period" }), res);
    expect(statusCode()).toBe(403);
    expect(json()).toMatchObject({ error: expect.any(String) });
  });

  it("isolates period report by organization", async () => {
    const orgA = randomUUID();
    const orgB = randomUUID();
    mockOrgId.mockReturnValue(orgA);
    await runInSatelliteTenant(orgA, async () => {
      const outletA = await seedOutlet(orgA, "A1");
      await prisma.ticket.create({
        data: {
          organizationId: orgA,
          outletId: outletA.id,
          status: "OPEN",
          totalAzn: 1,
          subtotalAzn: 1,
          openedAt: new Date("2026-06-01T12:00:00.000Z"),
        },
      });
    });
    mockOrgId.mockReturnValue(orgB);
    await runInSatelliteTenant(orgB, async () => {
      const outletB = await seedOutlet(orgB, "B1");
      await prisma.ticket.create({
        data: {
          organizationId: orgB,
          outletId: outletB.id,
          status: "OPEN",
          totalAzn: 99,
          subtotalAzn: 99,
          openedAt: new Date("2026-06-01T12:00:00.000Z"),
        },
      });
    });

    mockOrgId.mockReturnValue(orgA);
    const session = staffSession(orgA, [PERMISSIONS.SCREEN_SALES, PERMISSIONS.OUTLET_BIND]);
    mockSession.mockResolvedValue(session);
    const outletA = await runInSatelliteTenant(orgA, () =>
      prisma.outlet.findFirst({ where: { organizationId: orgA } }),
    );
    const { res, statusCode, json } = nestRes();
    await checks.getPeriod(
      nestReq({
        url: `/api/checks/period?from=2026-06-01&to=2026-06-01&outletId=${outletA!.id}`,
      }),
      res,
    );
    expect(statusCode()).toBe(200);
    const body = json() as { rows: { totalAzn: number }[] };
    expect(body.rows.every((r) => r.totalAzn !== 99)).toBe(true);
  });

  it("returns 403 for PIN staff on foreign outlet GET", async () => {
    const organizationId = randomUUID();
    mockOrgId.mockReturnValue(organizationId);
    const o1 = await runInSatelliteTenant(organizationId, () => seedOutlet(organizationId, "P1"));
    const o2 = await runInSatelliteTenant(organizationId, () => seedOutlet(organizationId, "P2"));
    const session = staffSession(organizationId, [PERMISSIONS.SCREEN_ADMIN_SETTINGS], {
      pin: true,
      outletId: o1.id,
    });
    mockSession.mockResolvedValue(session);
    const { res, statusCode } = nestRes();
    await outlets.get_0(nestReq({ url: `/api/outlets/${o2.id}`, params: { id: o2.id } }), res);
    expect(statusCode()).toBe(403);
  });

  it("PATCH outlet duplicate public slug returns PUBLIC_SLUG_TAKEN", async () => {
    const organizationId = randomUUID();
    mockOrgId.mockReturnValue(organizationId);
    const takenSlug = `cafe-${randomUUID().slice(0, 8)}`;
    await runInSatelliteTenant(organizationId, async () => {
      await seedOutlet(organizationId, "S1", takenSlug);
      await seedOutlet(organizationId, "S2", null);
    });
    const target = await runInSatelliteTenant(organizationId, () =>
      prisma.outlet.findFirst({ where: { organizationId, code: "S2" } }),
    );
    const session = staffSession(organizationId, [PERMISSIONS.OUTLETS_MANAGE]);
    mockSession.mockResolvedValue(session);
    const { res, statusCode, json } = nestRes();
    await outlets.patch_0(
      nestReq({
        method: "PATCH",
        url: `/api/outlets/${target!.id}`,
        params: { id: target!.id },
        body: { publicSlug: takenSlug },
      }),
      res,
    );
    expect(statusCode()).toBe(409);
    expect(json()).toMatchObject({ code: "PUBLIC_SLUG_TAKEN" });
  });

  it("PATCH outlet duplicate code does not return PUBLIC_SLUG_TAKEN", async () => {
    const organizationId = randomUUID();
    mockOrgId.mockReturnValue(organizationId);
    await runInSatelliteTenant(organizationId, async () => {
      await seedOutlet(organizationId, "DUPE");
      await seedOutlet(organizationId, "OTHER");
    });
    const target = await runInSatelliteTenant(organizationId, () =>
      prisma.outlet.findFirst({ where: { organizationId, code: "OTHER" } }),
    );
    const session = staffSession(organizationId, [PERMISSIONS.OUTLETS_MANAGE]);
    mockSession.mockResolvedValue(session);
    const { res, statusCode, json } = nestRes();
    await outlets.patch_0(
      nestReq({
        method: "PATCH",
        url: `/api/outlets/${target!.id}`,
        params: { id: target!.id },
        body: { code: "DUPE" },
      }),
      res,
    );
    expect(statusCode()).toBeGreaterThanOrEqual(400);
    const body = json() as { code?: string };
    expect(body?.code).not.toBe("PUBLIC_SLUG_TAKEN");
  });

  it("updates print job status through controller", async () => {
    const organizationId = randomUUID();
    mockOrgId.mockReturnValue(organizationId);
    const outlet = await runInSatelliteTenant(organizationId, () =>
      seedOutlet(organizationId, "PR"),
    );
    const ticket = await runInSatelliteTenant(organizationId, () =>
      prisma.ticket.create({
        data: {
          organizationId,
          outletId: outlet.id,
          status: "OPEN",
          totalAzn: 0,
          subtotalAzn: 0,
          openedAt: new Date(),
        },
      }),
    );
    const job = await runInSatelliteTenant(organizationId, () =>
      prisma.printJob.create({
        data: {
          organizationId,
          ticketId: ticket.id,
          type: "GUEST",
          status: "QUEUED",
          payload: {},
        },
      }),
    );
    mockOrgId.mockReturnValue(organizationId);
    const session = staffSession(organizationId, [PERMISSIONS.SCREEN_SALES], {
      outletId: outlet.id,
    });
    mockSession.mockResolvedValue(session);
    const { res, statusCode, json } = nestRes();
    await printJobs.patch(
      nestReq({
        method: "PATCH",
        url: `/api/print-jobs/${job.id}`,
        params: { id: job.id },
        body: { status: "PRINTED" },
      }),
      res,
    );
    expect(statusCode()).toBe(200);
    expect((json() as { job: { status: string } }).job.status).toBe("PRINTED");
  });

  it("classic in-house returns JSON array", async () => {
    const organizationId = randomUUID();
    await runInSatelliteTenant(organizationId, () => ensureOrgProfile(organizationId));
    mockOrgId.mockReturnValue(organizationId);
    mockSession.mockResolvedValue(staffSession(organizationId, [...HOTEL_READ_IN_HOUSE]));
    const { res, statusCode, json } = nestRes();
    await inHouse.get_0(nestReq({ url: "/api/in-house" }), res);
    expect(statusCode()).toBe(200);
    expect(Array.isArray(json())).toBe(true);
    expect(listInHouseGuests).toHaveBeenCalled();
  });

  it("in-house with includeUnavailable=1 can return 503", async () => {
    const organizationId = randomUUID();
    await runInSatelliteTenant(organizationId, () => ensureOrgProfile(organizationId));
    mockOrgId.mockReturnValue(organizationId);
    mockSession.mockResolvedValue(staffSession(organizationId, [...HOTEL_READ_IN_HOUSE]));
    const { res, statusCode, json } = nestRes();
    await inHouse.get_0(nestReq({ url: "/api/in-house?includeUnavailable=1" }), res);
    expect(statusCode()).toBe(503);
    expect(json()).toMatchObject({ unavailable: true, guests: [] });
    expect(listInHouseGuestsWithStatus).toHaveBeenCalled();
  });
});