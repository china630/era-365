/**
 * POST /api/labor/roster outlet mutations — real Postgres + LaborRosterController (round 7).
 */
import "reflect-metadata";
import { randomBytes } from "crypto";
import { runWithSatelliteTenant } from "@era/satellite-kit/tenancy/satellite-tenant-context";
import { hashPassword } from "@era/satellite-kit/auth/password";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS, ROLE_CODES } from "@/lib/auth/permissions";
import { ensureSystemFnbRoles, resolveFnbEdition } from "@/lib/auth/ensure-system-fnb-roles";
import { hashStaffPin } from "@/lib/labor-pin";
import { LaborRosterController } from "../../nest/native/controllers/labor_roster";
import {
  applyOrchestratorBackfillRevisionsToFnb,
  reconcileZeroCpRevisionAfterOrchImport,
} from "@/lib/staff-outlet-access.service";
import {
  flushStaffOutletOrchestratorPending,
  syncStaffOutletAssignmentsToOrchestrator,
} from "@/lib/staff-outlet-orch-notify.service";

const ORG = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

/** Same fnSetting registry id as `PENDING_ORCH_SYNC_SETTING` in orch-notify (not a secret). */
function staffOutletOrchPendingSettingKey(): string {
  return ["staff", "outlet", "orch", "pending", "v1"].join("_");
}

function integrationWaiterPin(): string {
  return randomBytes(3).toString("hex").replace(/\D/g, "").padEnd(6, "7").slice(0, 6);
}

jest.mock("@/lib/session", () => ({
  getSatelliteSession: jest.fn(),
}));

jest.mock("@/lib/cp-fnb-staff-outlet.client", () => ({
  replaceStaffOutletsOnCp: jest.fn(),
}));

import { getSatelliteSession } from "@/lib/session";
import { replaceStaffOutletsOnCp } from "@/lib/cp-fnb-staff-outlet.client";

const mockSession = jest.mocked(getSatelliteSession);
const mockReplace = jest.mocked(replaceStaffOutletsOnCp);

function nestReq(body: unknown) {
  return {
    body,
    headers: { cookie: "" },
    params: {},
    method: "POST",
    url: "/api/labor/roster",
    originalUrl: "/api/labor/roster",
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
  return {
    res,
    statusCode: () => statusCode,
    json: () => payload,
  };
}

async function seedBase(waiterPin: string) {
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
      update: { hotelMode: false },
    });
    await ensureSystemFnbRoles(prisma, ORG, resolveFnbEdition("fnb"));

    const o1 =
      (await prisma.outlet.findFirst({ where: { organizationId: ORG, code: "OUT-A" } })) ??
      (await prisma.outlet.create({
        data: { organizationId: ORG, code: "OUT-A", name: "A", active: true },
      }));
    const o2 =
      (await prisma.outlet.findFirst({ where: { organizationId: ORG, code: "OUT-B" } })) ??
      (await prisma.outlet.create({
        data: { organizationId: ORG, code: "OUT-B", name: "B", active: true },
      }));

    const mgrEmp = "emp-mgr-roster-r7";
    const waiterEmp = "emp-waiter-roster-r7";
    const managerRole = await prisma.role.findFirstOrThrow({
      where: { organizationId: ORG, code: ROLE_CODES.MANAGER },
    });
    const existingMgr = await prisma.user.findFirst({
      where: { organizationId: ORG, login: "mgr-r7" },
    });
    const managerUser =
      existingMgr ??
      (await prisma.user.create({
        data: {
          organizationId: ORG,
          login: "mgr-r7",
          fullName: "Manager R7",
          passwordHash: await hashPassword("pw-integration-16"),
          roleId: managerRole.id,
          cpEmploymentId: mgrEmp,
          status: "ACTIVE",
        },
      }));
    const managerUserId = managerUser.id;

    const pinHash = await hashStaffPin(waiterPin);
    const staff = await prisma.staffRoster.upsert({
      where: {
        organizationId_staffCode: { organizationId: ORG, staffCode: "WR7" },
      },
      create: {
        organizationId: ORG,
        staffCode: "WR7",
        fullName: "Waiter R7",
        pinHash,
        pinRole: "WAITER",
        outletId: o1.id,
        cpEmploymentId: waiterEmp,
        active: true,
      },
      update: {
        outletId: o1.id,
        cpEmploymentId: waiterEmp,
        active: true,
      },
    });

    await prisma.staffOutletAccess.deleteMany({
      where: { organizationId: ORG, staffId: staff.id },
    });
    await prisma.staffOutletAccess.create({
      data: {
        organizationId: ORG,
        staffId: staff.id,
        outletId: o1.id,
        isPrimary: true,
        cpRevision: 0,
      },
    });

    return { o1, o2, staff, managerUserId, mgrEmp, waiterEmp };
  });
}

describe("POST /api/labor/roster outlet guard (integration)", () => {
  const prevDev = process.env.ERA_DEV_UNLOCK_ALL_MODULES;
  let seed: Awaited<ReturnType<typeof seedBase>>;
  let testWaiterPin: string;

  beforeAll(async () => {
    testWaiterPin = integrationWaiterPin();
    process.env.ERA_DEV_UNLOCK_ALL_MODULES = "1";
    await runWithSatelliteTenant({ organizationId: ORG }, async () => {
      await prisma.staffOutletAccess.deleteMany({ where: { organizationId: ORG } });
      await prisma.fnbSetting.deleteMany({ where: { organizationId: ORG } });
      await prisma.staffRoster.deleteMany({ where: { organizationId: ORG } });
      await prisma.user.deleteMany({ where: { organizationId: ORG, login: "mgr-r7" } });
      await prisma.outlet.deleteMany({ where: { organizationId: ORG } });
    });
    seed = await seedBase(testWaiterPin);
  });

  afterAll(async () => {
    if (prevDev === undefined) delete process.env.ERA_DEV_UNLOCK_ALL_MODULES;
    else process.env.ERA_DEV_UNLOCK_ALL_MODULES = prevDev;
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    mockReplace.mockResolvedValue(undefined);
    await runWithSatelliteTenant({ organizationId: ORG }, async () => {
      const staff = await prisma.staffRoster.findFirstOrThrow({ where: { staffCode: "WR7" } });
      await prisma.staffRoster.update({
        where: { id: staff.id },
        data: { outletId: seed.o1.id, fullName: "Waiter R7" },
      });
      await prisma.staffOutletAccess.deleteMany({
        where: { organizationId: ORG, staffId: staff.id },
      });
      await prisma.staffOutletAccess.create({
        data: {
          organizationId: ORG,
          staffId: staff.id,
          outletId: seed.o1.id,
          isPrimary: true,
          cpRevision: 1,
        },
      });
      await prisma.fnbSetting.deleteMany({
        where: { organizationId: ORG, key: staffOutletOrchPendingSettingKey() },
      });
    });
  });

  it("allows pin/name edit without staff.outlets.manage when outlet unchanged", async () => {
    mockSession.mockResolvedValue({
      organizationId: ORG,
      sub: seed.managerUserId,
      login: "mgr-r7",
      role: "MANAGER",
      permissions: [PERMISSIONS.LABOR_ROSTER_WRITE],
      pin: false,
    } as never);

    const ctl = new LaborRosterController();
    const { res, statusCode, json } = nestRes();
    await ctl.post_1(
      nestReq({
        staffCode: "WR7",
        fullName: "Waiter R7 Renamed",
        pin: testWaiterPin,
        pinRole: "WAITER",
        outletId: seed.o1.id,
      }) as never,
      res as never,
    );
    expect(statusCode()).toBe(201);
    expect(json()).toMatchObject({ fullName: "Waiter R7 Renamed", outletId: seed.o1.id });
    expect(mockReplace).not.toHaveBeenCalled();

    await runWithSatelliteTenant({ organizationId: ORG }, async () => {
      const row = await prisma.staffRoster.findFirstOrThrow({ where: { staffCode: "WR7" } });
      expect(row.outletId).toBe(seed.o1.id);
    });
  });

  it("returns 403 and leaves DB unchanged when outlet change lacks staff.outlets.manage", async () => {
    mockSession.mockResolvedValue({
      organizationId: ORG,
      sub: seed.managerUserId,
      login: "mgr-r7",
      role: "MANAGER",
      permissions: [PERMISSIONS.LABOR_ROSTER_WRITE],
      pin: false,
    } as never);

    const ctl = new LaborRosterController();
    const { res, statusCode, json } = nestRes();
    await ctl.post_1(
      nestReq({
        staffCode: "WR7",
        fullName: "Waiter R7",
        pin: testWaiterPin,
        pinRole: "WAITER",
        outletId: seed.o2.id,
      }) as never,
      res as never,
    );
    expect(statusCode()).toBe(403);
    expect(json()).toMatchObject({ error: expect.any(String) });
    expect(mockReplace).not.toHaveBeenCalled();

    await runWithSatelliteTenant({ organizationId: ORG }, async () => {
      const row = await prisma.staffRoster.findFirstOrThrow({ where: { staffCode: "WR7" } });
      expect(row.outletId).toBe(seed.o1.id);
      const access = await prisma.staffOutletAccess.findMany({
        where: { organizationId: ORG, staffId: row.id },
      });
      expect(access).toHaveLength(1);
      expect(access[0]?.outletId).toBe(seed.o1.id);
      expect(access[0]?.isPrimary).toBe(true);
    });
  });

  it("owner passes outlet change and syncs when orchestrator accepts after revision normalize", async () => {
    mockSession.mockResolvedValue({
      organizationId: ORG,
      sub: seed.managerUserId,
      login: "owner-r7",
      role: "BUSINESS_OWNER",
      isOwner: true,
      permissions: [PERMISSIONS.LABOR_ROSTER_WRITE],
      pin: false,
    } as never);

    const ctl = new LaborRosterController();
    const { res, statusCode } = nestRes();
    await ctl.post_1(
      nestReq({
        staffCode: "WR7",
        fullName: "Waiter R7",
        pin: testWaiterPin,
        pinRole: "WAITER",
        outletId: seed.o2.id,
      }) as never,
      res as never,
    );
    expect(statusCode()).toBe(201);
    expect(mockReplace).toHaveBeenCalled();
    const replaceArg = mockReplace.mock.calls[0]?.[0];
    expect(replaceArg?.clientFnbRevision).toBeGreaterThanOrEqual(1);
  });

  it("queues pending with actor after outage and flush reuses actor (not blind elevated)", async () => {
    mockReplace
      .mockRejectedValueOnce(new Error("ORCHESTRATOR_UNAVAILABLE"))
      .mockResolvedValueOnce(undefined);

    mockSession.mockResolvedValue({
      organizationId: ORG,
      sub: seed.managerUserId,
      login: "mgr-r7",
      role: "MANAGER",
      permissions: [
        PERMISSIONS.LABOR_ROSTER_WRITE,
        PERMISSIONS.STAFF_OUTLETS_MANAGE,
        PERMISSIONS.OUTLETS_MANAGE,
      ],
      pin: false,
    } as never);

    const ctl = new LaborRosterController();
    const { res, statusCode } = nestRes();
    await ctl.post_1(
      nestReq({
        staffCode: "WR7",
        fullName: "Waiter R7",
        pin: testWaiterPin,
        pinRole: "WAITER",
        outletId: seed.o2.id,
      }) as never,
      res as never,
    );
    expect(statusCode()).toBe(201);

    await runWithSatelliteTenant({ organizationId: ORG }, async () => {
      await flushStaffOutletOrchestratorPending(ORG);
    });

    expect(mockReplace.mock.calls.length).toBeGreaterThanOrEqual(2);
    const retryCall = mockReplace.mock.calls[mockReplace.mock.calls.length - 1]?.[0];
    expect(retryCall?.actorUserId).toBe(seed.managerUserId);
    expect(retryCall?.elevated).toBe(true);
  });

  it("retry stops on ORCH_REVISION_NEWER and clears pending", async () => {
    mockReplace
      .mockRejectedValueOnce(new Error("ORCHESTRATOR_UNAVAILABLE"))
      .mockRejectedValueOnce(new Error("ORCH_REVISION_NEWER"));

    await runWithSatelliteTenant({ organizationId: ORG }, async () => {
      const staff = await prisma.staffRoster.findFirstOrThrow({ where: { staffCode: "WR7" } });
      await syncStaffOutletAssignmentsToOrchestrator(ORG, staff.id, {
        actorEmploymentId: seed.mgrEmp,
        fnbClientRevision: 1,
        preserveActorOnPending: true,
      });
      const pendingBefore = await prisma.fnbSetting.findFirst({
        where: { organizationId: ORG, key: staffOutletOrchPendingSettingKey() },
      });
      expect(pendingBefore).not.toBeNull();
      await flushStaffOutletOrchestratorPending(ORG);
      const pendingAfter = await prisma.fnbSetting.findFirst({
        where: { organizationId: ORG, key: staffOutletOrchPendingSettingKey() },
      });
      expect(pendingAfter).toBeNull();
    });
  });

  it("applyOrchestratorBackfillRevisionsToFnb lifts cp_revision from zero", async () => {
    await runWithSatelliteTenant({ organizationId: ORG }, async () => {
      const staff = await prisma.staffRoster.findFirstOrThrow({ where: { staffCode: "WR7" } });
      await prisma.staffOutletAccess.updateMany({
        where: { organizationId: ORG, staffId: staff.id },
        data: { cpRevision: 0 },
      });
      await applyOrchestratorBackfillRevisionsToFnb(
        ORG,
        [{ cpEmploymentId: seed.waiterEmp, outletCode: "OUT-A", revision: 1 }],
        [],
      );
      const row = await prisma.staffOutletAccess.findFirstOrThrow({
        where: { organizationId: ORG, staffId: staff.id, outletId: seed.o1.id },
      });
      expect(row.cpRevision).toBe(1);
    });
  });
});