/**
 * Real Postgres + kit satellite tenant extension + ALS (process bind cleared).
 * Exercises Nest auth controllers (not mocked Prisma): terminal bind → roster → PIN → me,
 * refresh (refresh cookie only), mutation audit row for the session org.
 */
import "reflect-metadata";
import { randomUUID } from "crypto";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import {
  authCookieName,
  signSatelliteSession,
  verifySatelliteSession,
} from "@era/satellite-kit/auth/session";
import { hashPassword } from "@era/satellite-kit/auth/password";
import { signSatelliteRefreshToken } from "@era/satellite-kit/auth/satellite-staff-refresh";
import { satelliteStaffRefreshCookieName } from "@era/satellite-kit/auth/satellite-staff-cookie-names";
import {
  clearStaffSessionRevocationsForTests,
  resolveStaffSessionRevocationRedisUrl,
} from "@era/satellite-kit/auth/staff-session-revocation";
import { handleSatelliteStaffRefreshRequest } from "@era/satellite-kit/nest/satellite-staff-refresh-handler";
import {
  createSatelliteApiController,
  SatelliteMutationAuditInterceptor,
} from "@era/satellite-kit/nest/satellite-mutation-audit";
import { clearProcessOrganizationBind } from "@era/satellite-kit/tenancy/organization-bind-runtime";
import { runWithSatelliteTenant } from "@era/satellite-kit/tenancy/satellite-tenant-context";
import { prisma } from "@/lib/prisma";
import { ensureSystemFnbRoles, resolveFnbEdition } from "@/lib/auth/ensure-system-fnb-roles";
import { ROLE_CODES } from "@/lib/auth/permissions";
import { TERMINAL_COOKIE } from "@/lib/terminal-cookie";
import { AuthTerminalController } from "../../nest/native/controllers/auth_terminal";
import { AuthPinController } from "../../nest/native/controllers/auth_pin";
import { AuthMeController } from "../../nest/native/controllers/auth_me";
import { AuthLogoutController } from "../../nest/native/controllers/auth_logout";
import { AuthRefreshController } from "../../nest/native/controllers/auth_refresh";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";

jest.mock("@era/satellite-kit/auth/orchestrator-staff-auth", () => ({
  verifyStaffCredentialsWithOrchestrator: jest.fn(async () => ({
    userId: "00000000-0000-4000-8000-000000000099",
    sessionVersion: 0,
  })),
  orchestratorStaffAuthClientFromEnv: jest.fn(() => ({
    controlPlaneBaseUrl: "http://127.0.0.1:4000",
    serviceToken: "integration-test-token-16ch", // secrets-scan:allow integration mock S2S token fixture
  })),
}));

jest.mock("@era/satellite-kit/auth/roster-orchestrator-staff-link", () => {
  const actual = jest.requireActual("@era/satellite-kit/auth/roster-orchestrator-staff-link");
  return {
    ...actual,
    verifyRosterPinWithOrchestrator: jest.fn(async () => true),
  };
});

const authenticateFnbStaffLogin = jest.fn();
jest.mock("@/lib/fnb-auth.service", () => {
  const actual = jest.requireActual("@/lib/fnb-auth.service");
  return {
    ...actual,
    authenticateFnbStaffLogin: (...args: unknown[]) => authenticateFnbStaffLogin(...args),
  };
});

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CP_MANAGER = "00000000-0000-4000-8000-00000000a001";

type Seed = {
  managerUserId: string;
  outletId: string;
  staffId: string;
  waiterLogin: string;
};

function nestReq(init: {
  body?: unknown;
  cookies?: Record<string, string>;
  headers?: Record<string, string>;
}) {
  const cookieParts = Object.entries(init.cookies ?? {}).map(
    ([k, v]) => `${k}=${encodeURIComponent(v)}`,
  );
  const cookieHeader = cookieParts.join("; ");
  return {
    body: init.body,
    headers: { ...init.headers, cookie: cookieHeader },
    params: {},
    method: "POST",
    url: "/",
    originalUrl: "/",
    get(name: string) {
      const key = name.toLowerCase();
      if (key === "cookie") return cookieHeader;
      return init.headers?.[name] ?? init.headers?.[key];
    },
  };
}

function nestRes() {
  let statusCode = 200;
  let payload: unknown;
  const cookies: Record<string, string> = {};
  const res = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(data: unknown) {
      payload = data;
      return this;
    },
    send(data: unknown) {
      payload = data;
      return this;
    },
    cookie(name: string, value: string) {
      cookies[name] = value;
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
    cookies,
  };
}

async function seedOrg(organizationId: string, tag: string): Promise<Seed> {
  return runWithSatelliteTenant({ organizationId }, async () => {
    await prisma.fnbOrgProfile.upsert({
      where: { organizationId },
      create: {
        organizationId,
        edition: "fnb",
        hotelMode: false,
        enabledPresets: [],
        waiterPinPacks: 1,
        activeModules: [],
        businessDayStart: "06:00",
      },
      update: {},
    });
    const edition = resolveFnbEdition("fnb");
    await ensureSystemFnbRoles(prisma, organizationId, edition);

    const managerRole =
      (await prisma.role.findFirst({
        where: { organizationId, code: ROLE_CODES.MANAGER },
      })) ??
      (await prisma.role.create({
        data: {
          organizationId,
          code: ROLE_CODES.MANAGER,
          name: "Manager",
          permissionsJson: "[]",
          isSystem: true,
        },
      }));

    const waiterRole =
      (await prisma.role.findFirst({
        where: { organizationId, code: ROLE_CODES.WAITER },
      })) ??
      (await prisma.role.create({
        data: {
          organizationId,
          code: ROLE_CODES.WAITER,
          name: "Waiter",
          permissionsJson: "[]",
          isSystem: true,
        },
      }));

    const outletCode = `T-${tag}`;
    const outlet =
      (await prisma.outlet.findFirst({
        where: { organizationId, code: outletCode },
      })) ??
      (await prisma.outlet.create({
        data: {
          organizationId,
          code: outletCode,
          name: `Till ${tag}`,
          capTill: true,
          active: true,
        },
      }));

    const passwordHash = await hashPassword("integration-manager-pw-16");
    const managerLogin = `mgr-${tag}`;
    // PK = orchestrator UUID so industry PK migrate SQL (run in sibling integration specs) is a no-op for these fixtures.
    const controlPlaneUserId = tag === "a" ? CP_MANAGER : randomUUID();
    const manager =
      (await prisma.user.findFirst({
        where: { organizationId, login: managerLogin },
      })) ??
      (await prisma.user.create({
        data: {
          id: controlPlaneUserId,
          organizationId,
          login: managerLogin,
          fullName: `Manager ${tag}`,
          passwordHash,
          roleId: managerRole.id,
          controlPlaneUserId,
          cpEmploymentId: `emp-mgr-${tag}`,
          status: "ACTIVE",
        },
      }));

    const empId = `emp-waiter-${tag}`;
    const waiterLogin = `waiter-${tag}`;
    const linkedUser =
      (await prisma.user.findFirst({
        where: { organizationId, cpEmploymentId: empId },
      })) ??
      (await prisma.user.create({
        data: {
          organizationId,
          login: waiterLogin,
          fullName: `Waiter ${tag}`,
          passwordHash: await hashPassword("unused"),
          roleId: waiterRole.id,
          cpEmploymentId: empId,
          status: "ACTIVE",
        },
      }));

    const pinHash = await hashPassword("482917"); // secrets-scan:allow integration staff PIN fixture
    const staffCode = `W-${tag}`;
    const staff =
      (await prisma.staffRoster.findFirst({
        where: { organizationId, staffCode },
      })) ??
      (await prisma.staffRoster.create({
        data: {
          organizationId,
          staffCode,
          fullName: `Waiter ${tag}`,
          pinHash,
          pinRole: "WAITER",
          outletId: outlet.id,
          cpEmploymentId: empId,
          active: true,
        },
      }));

    await prisma.staffOutletAccess.upsert({
      where: {
        organizationId_staffId_outletId: {
          organizationId,
          staffId: staff.id,
          outletId: outlet.id,
        },
      },
      create: {
        organizationId,
        staffId: staff.id,
        outletId: outlet.id,
        isPrimary: true,
        cpRevision: 1,
      },
      update: { isPrimary: true },
    });

    return {
      managerUserId: manager.id,
      outletId: outlet.id,
      staffId: staff.id,
      waiterLogin: linkedUser.login,
    };
  });
}

describe("fnb SHARED auth tenant (integration)", () => {
  const prevAuthSecret = process.env.AUTH_JWT_SECRET;
  const prevDevUnlock = process.env.ERA_DEV_UNLOCK_ALL_MODULES;
  let seedA: Seed;
  let seedB: Seed;

  beforeAll(async () => {
    process.env.AUTH_JWT_SECRET = "test-secret-at-least-16-chars"; // secrets-scan:allow test fixture AUTH_JWT_SECRET
    process.env.ERA_DEV_UNLOCK_ALL_MODULES = "1";
    clearProcessOrganizationBind();
    seedA = await seedOrg(ORG_A, "a");
    seedB = await seedOrg(ORG_B, "b");
  });

  afterAll(async () => {
    if (prevAuthSecret === undefined) delete process.env.AUTH_JWT_SECRET;
    else process.env.AUTH_JWT_SECRET = prevAuthSecret;
    if (prevDevUnlock === undefined) delete process.env.ERA_DEV_UNLOCK_ALL_MODULES;
    else process.env.ERA_DEV_UNLOCK_ALL_MODULES = prevDevUnlock;
    await prisma.$disconnect();
  });

  beforeEach(() => {
    clearProcessOrganizationBind();
    jest.clearAllMocks();
  });

  it("controllers: terminal bind → roster → PIN → /me; refresh; audit (two orgs)", async () => {
    authenticateFnbStaffLogin.mockResolvedValue({
      ok: true,
      user: {
        id: seedA.managerUserId,
        login: "mgr-a",
        status: "ACTIVE",
        organizationId: ORG_A,
        role: { code: ROLE_CODES.MANAGER, permissionsJson: "[]" },
      },
      organizationId: ORG_A,
      orchestratorUserId: CP_MANAGER,
      sessionVersion: 0,
      verified: {} as never,
    });

    const terminalCtl = new AuthTerminalController();
    const pinCtl = new AuthPinController();
    const meCtl = new AuthMeController();

    const bindReq = nestReq({
      body: { outletId: seedA.outletId },
      headers: { "x-forwarded-for": "203.0.113.10" },
    });
    const bindWrap = nestRes();
    await terminalCtl.post_1(bindReq as never, bindWrap.res as never);
    expect(bindWrap.statusCode()).toBe(200);
    expect(bindWrap.json()).toMatchObject({ bound: true });
    const terminalToken = bindWrap.cookies[TERMINAL_COOKIE];
    expect(terminalToken).toBeTruthy();

    const rosterReq = nestReq({ cookies: { [TERMINAL_COOKIE]: terminalToken } });
    const rosterWrap = nestRes();
    await terminalCtl.get_0(rosterReq as never, rosterWrap.res as never);
    expect(rosterWrap.statusCode()).toBe(200);
    const rosterBody = rosterWrap.json() as { bound: boolean; staff?: unknown };
    expect(rosterBody.bound).toBe(true);
    expect(rosterBody.staff).toBeUndefined();

    const pinReq = nestReq({
      body: { login: seedA.waiterLogin, pin: "482917" }, // secrets-scan:allow integration staff PIN fixture
      cookies: { [TERMINAL_COOKIE]: terminalToken },
      headers: { "x-forwarded-for": "203.0.113.11" },
    });
    const pinWrap = nestRes();
    await pinCtl.post_0(pinReq as never, pinWrap.res as never);
    expect(pinWrap.statusCode()).toBe(200);
    const sessionToken = pinWrap.cookies[authCookieName()];
    expect(sessionToken).toBeTruthy();

    const meReq = nestReq({ cookies: { [authCookieName()]: sessionToken } });
    const meWrap = nestRes();
    await meCtl.get_0(meReq as never, meWrap.res as never);
    expect(meWrap.statusCode()).toBe(200);
    const meBody = meWrap.json() as { id?: string; organizationId?: string };
    expect(meBody.id).toBe(seedA.staffId);
    expect(meBody.organizationId).toBe(ORG_A);

    const refresh = await signSatelliteRefreshToken({
      sub: CP_MANAGER,
      organizationId: ORG_A,
      sessionVersion: 0,
    });
    const refreshName = satelliteStaffRefreshCookieName(SAT_STAFF_SERVICE);
    const refreshWrap = nestRes();
    const refreshOut = await handleSatelliteStaffRefreshRequest({
      req: { headers: { cookie: `${refreshName}=${refresh}` } },
      res: refreshWrap.res as never,
      service: SAT_STAFF_SERVICE,
      loadUserForRefresh: async (sub, organizationId) => {
        if (!organizationId) return null;
        const row = await runWithSatelliteTenant({ organizationId }, async () =>
          prisma.user.findFirst({
            where: {
              organizationId,
              OR: [{ controlPlaneUserId: sub }, { id: sub }],
            },
            include: { role: true },
          }),
        );
        if (!row || row.status !== "ACTIVE") return null;
        return {
          id: row.id,
          active: true,
          sessionVersion: row.sessionVersion,
          sessionPayload: {
            sub: row.controlPlaneUserId ?? row.id,
            login: row.login,
            role: row.role.code,
            fullName: row.fullName,
            organizationId,
            permissions: [],
          },
        };
      },
    });
    expect(refreshOut.ok).toBe(true);

    const auditBefore = await runWithSatelliteTenant({ organizationId: ORG_A }, async () =>
      prisma.satelliteAuditLog.count({ where: { organizationId: ORG_A } }),
    );

    const router = (
      req: { method?: string; url?: string },
      res: { status: (code: number) => { json: (b: unknown) => void } },
    ) => {
      if (req.method === "POST" && (req.url ?? "").startsWith("/api/integration-probe")) {
        res.status(200).json({ ok: true });
        return;
      }
      res.status(404).json({ error: "missing" });
    };
    const Api = createSatelliteApiController(router as never);
    @Module({ controllers: [Api] })
    class ProbeMod {}
    const app = await NestFactory.create(ProbeMod, { logger: false });
    app.useGlobalInterceptors(
      new SatelliteMutationAuditInterceptor(async (row) => {
        await prisma.satelliteAuditLog.create({ data: row });
      }),
    );
    await app.listen(0);
    const address = app.getHttpServer().address();
    const port = typeof address === "object" && address ? address.port : 0;
    const accessForAudit = await signSatelliteSession({
      sub: seedA.staffId,
      login: seedA.waiterLogin,
      role: ROLE_CODES.WAITER,
      fullName: "Waiter a",
      organizationId: ORG_A,
      permissions: [],
      pin: true,
      outletId: seedA.outletId,
    });
    const probe = await fetch(`http://127.0.0.1:${port}/api/integration-probe`, {
      method: "POST",
      headers: { cookie: `${authCookieName()}=${accessForAudit}` },
    });
    expect(probe.status).toBe(200);
    await new Promise((r) => setTimeout(r, 250));
    await app.close();

    const auditAfter = await runWithSatelliteTenant({ organizationId: ORG_A }, async () =>
      prisma.satelliteAuditLog.count({ where: { organizationId: ORG_A } }),
    );
    expect(auditAfter).toBeGreaterThan(auditBefore);
    const row = await runWithSatelliteTenant({ organizationId: ORG_A }, async () =>
      prisma.satelliteAuditLog.findFirst({
        where: { organizationId: ORG_A },
        orderBy: { createdAt: "desc" },
      }),
    );
    expect(row?.organizationId).toBe(ORG_A);
  });

  it("Redis logout after PIN session revokes refresh replay", async () => {
    if (!resolveStaffSessionRevocationRedisUrl()) {
      return;
    }
    process.env.STAFF_SESSION_REVOCATION_REDIS = "1";
    clearStaffSessionRevocationsForTests();

    authenticateFnbStaffLogin.mockResolvedValue({
      ok: true,
      user: {
        id: seedA.managerUserId,
        login: "mgr-a",
        status: "ACTIVE",
        organizationId: ORG_A,
        role: { code: ROLE_CODES.MANAGER, permissionsJson: "[]" },
      },
      organizationId: ORG_A,
      orchestratorUserId: CP_MANAGER,
      sessionVersion: 0,
      verified: {} as never,
    });

    const terminalCtl = new AuthTerminalController();
    const pinCtl = new AuthPinController();
    const bindWrap = nestRes();
    await terminalCtl.post_1(
      nestReq({
        body: { outletId: seedA.outletId },
        headers: { "x-forwarded-for": "203.0.113.20" },
      }) as never,
      bindWrap.res as never,
    );
    const terminalToken = bindWrap.cookies[TERMINAL_COOKIE];
    expect(terminalToken).toBeTruthy();

    const pinWrap = nestRes();
    await pinCtl.post_0(
      nestReq({
        body: { login: seedA.waiterLogin, pin: "482917" }, // secrets-scan:allow integration staff PIN fixture
        cookies: { [TERMINAL_COOKIE]: terminalToken },
        headers: { "x-forwarded-for": "203.0.113.21" },
      }) as never,
      pinWrap.res as never,
    );
    expect(pinWrap.statusCode()).toBe(200);
    const accessName = authCookieName();
    const sessionToken = pinWrap.cookies[accessName];
    expect(sessionToken).toBeTruthy();
    const claims = await verifySatelliteSession(sessionToken!);
    expect(claims.sid).toBeTruthy();

    const refreshName = satelliteStaffRefreshCookieName(SAT_STAFF_SERVICE);
    const refreshA = await signSatelliteRefreshToken({
      sub: claims.sub,
      organizationId: ORG_A,
      sessionVersion: claims.sessionVersion ?? 0,
      sid: claims.sid,
    });

    const logoutCtl = new AuthLogoutController();
    const logoutWrap = nestRes();
    await logoutCtl.post_0(
      nestReq({
        cookies: { [accessName]: sessionToken, [refreshName]: refreshA },
      }) as never,
      logoutWrap.res as never,
    );
    expect(logoutWrap.statusCode()).toBe(200);

    const refreshCtl = new AuthRefreshController();
    const replayWrap = nestRes();
    await refreshCtl.post(
      nestReq({ cookies: { [refreshName]: refreshA } }) as never,
      replayWrap.res as never,
    );
    expect(replayWrap.statusCode()).toBe(401);

    const sidB = randomUUID();
    const refreshB = await signSatelliteRefreshToken({
      sub: seedB.managerUserId,
      organizationId: ORG_B,
      sessionVersion: 0,
      sid: sidB,
    });
    const okWrap = nestRes();
    await refreshCtl.post(
      nestReq({ cookies: { [refreshName]: refreshB } }) as never,
      okWrap.res as never,
    );
    expect(okWrap.statusCode()).toBe(200);
  });
});