/**
 * After industry_fnb_pos PK migration: real Postgres password login, /me, refresh, logout, PIN.
 */
import "reflect-metadata";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { hashPassword } from "@era/satellite-kit/auth/password";
import { authCookieName } from "@era/satellite-kit/auth/session";
import { signSatelliteRefreshToken } from "@era/satellite-kit/auth/satellite-staff-refresh";
import { satelliteStaffRefreshCookieName } from "@era/satellite-kit/auth/satellite-staff-cookie-names";
import { handleSatelliteStaffRefreshRequest } from "@era/satellite-kit/nest/satellite-staff-refresh-handler";
import { upsertLoginOrgNo, clearLoginOrgNoCacheForTests } from "@era/satellite-kit/auth/resolve-login-org";
import { runWithSatelliteTenant } from "@era/satellite-kit/tenancy/satellite-tenant-context";
import { clearProcessOrganizationBind } from "@era/satellite-kit/tenancy/organization-bind-runtime";
import { prisma } from "@/lib/prisma";
import { ensureSystemFnbRoles, resolveFnbEdition } from "@/lib/auth/ensure-system-fnb-roles";
import { ROLE_CODES } from "@/lib/auth/permissions";
import { TERMINAL_COOKIE } from "@/lib/terminal-cookie";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { AuthLoginController } from "../../nest/native/controllers/auth_login";
import { AuthLogoutController } from "../../nest/native/controllers/auth_logout";
import { AuthMeController } from "../../nest/native/controllers/auth_me";
import { AuthTerminalController } from "../../nest/native/controllers/auth_terminal";
import { AuthPinController } from "../../nest/native/controllers/auth_pin";

const orchVerifyState = { userId: "" };

jest.mock("@era/satellite-kit/auth/orchestrator-staff-auth", () => ({
  verifyStaffCredentialsWithOrchestrator: jest.fn(async (_client, req) => ({
    userId: orchVerifyState.userId,
    email: `${req.identifier}@integration.test`,
    sessionVersion: 0,
    active: { organizationId: req.organizationId },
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

const MANAGER_PASSWORD = "post-migrate-pw-16ch";
const WAITER_PIN = "482917"; // secrets-scan:allow integration staff PIN fixture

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
    headers: { ...init.headers, cookie: cookieHeader, host: "fnb.example" },
    params: {},
    method: "POST",
    url: "/",
    originalUrl: "/",
    get(name: string) {
      const key = name.toLowerCase();
      if (key === "cookie") return cookieHeader;
      if (key === "host") return "fnb.example";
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

describe("unified auth post-migrate (integration)", () => {
  const prevAuthSecret = process.env.AUTH_JWT_SECRET;
  const prevDevUnlock = process.env.ERA_DEV_UNLOCK_ALL_MODULES;
  let organizationId: string;
  let orchUserId: string;
  let legacyUserId: string;
  let outletId: string;
  let staffRosterId: string;
  let managerLogin: string;
  let orgNo: string;

  beforeAll(async () => {
    process.env.AUTH_JWT_SECRET = "test-secret-at-least-16-chars"; // secrets-scan:allow test fixture AUTH_JWT_SECRET
    process.env.ERA_DEV_UNLOCK_ALL_MODULES = "1";
    clearProcessOrganizationBind();
    clearLoginOrgNoCacheForTests();

    organizationId = randomUUID();
    orchUserId = randomUUID();
    orchVerifyState.userId = orchUserId;
    legacyUserId = `cmigpost${organizationId.replace(/-/g, "").slice(0, 16)}`;
    orgNo = String(100_000 + Math.floor(Math.random() * 899_999));
    upsertLoginOrgNo(orgNo, organizationId);
    managerLogin = `mgr-post-${organizationId.slice(0, 8)}`;

    await runWithSatelliteTenant({ organizationId }, async () => {
      await prisma.fnbOrgProfile.create({
        data: {
          organizationId,
          edition: "fnb",
          hotelMode: false,
          enabledPresets: [],
          waiterPinPacks: 1,
          activeModules: [],
          businessDayStart: "06:00",
        },
      });
      const edition = resolveFnbEdition("fnb");
      await ensureSystemFnbRoles(prisma, organizationId, edition);

      const managerRole = await prisma.role.findFirstOrThrow({
        where: { organizationId, code: ROLE_CODES.MANAGER },
      });
      const waiterRole = await prisma.role.findFirstOrThrow({
        where: { organizationId, code: ROLE_CODES.WAITER },
      });

      const passwordHash = await hashPassword(MANAGER_PASSWORD);
      await prisma.user.create({
        data: {
          id: legacyUserId,
          organizationId,
          login: managerLogin,
          fullName: "Post-migrate Manager",
          passwordHash,
          roleId: managerRole.id,
          controlPlaneUserId: orchUserId,
          cpEmploymentId: `emp-mgr-${organizationId.slice(0, 8)}`,
          status: "ACTIVE",
        },
      });

      const outlet = await prisma.outlet.create({
        data: {
          organizationId,
          code: "POST-MIG",
          name: "Post migrate till",
          capTill: true,
          active: true,
        },
      });
      outletId = outlet.id;

      const empId = `emp-waiter-${organizationId.slice(0, 8)}`;
      await prisma.user.create({
        data: {
          organizationId,
          login: `waiter-${organizationId.slice(0, 8)}`,
          fullName: "Waiter",
          passwordHash: await hashPassword("unused"),
          roleId: waiterRole.id,
          cpEmploymentId: empId,
          status: "ACTIVE",
        },
      });

      const pinHash = await hashPassword(WAITER_PIN);
      const staff = await prisma.staffRoster.create({
        data: {
          organizationId,
          staffCode: "W-POST",
          fullName: "Waiter post-migrate",
          pinHash,
          pinRole: "WAITER",
          outletId: outlet.id,
          cpEmploymentId: empId,
          active: true,
        },
      });
      staffRosterId = staff.id;
    });

    const root = path.resolve(__dirname, "../../..");
    const migrateSql = fs.readFileSync(
      path.join(root, "scripts/unified-auth/migrate-industry_fnb_pos-user-ids.sql"),
      "utf8",
    );
    const { Client } = createRequire(path.join(root, "packages/satellite-kit/package.json"))("pg");
    const pg = new Client({ connectionString: process.env.DATABASE_URL });
    await pg.connect();
    try {
      await pg.query(migrateSql);
    } finally {
      await pg.end();
    }

    const row = await runWithSatelliteTenant({ organizationId }, async () =>
      prisma.user.findFirst({
        where: { login: managerLogin, organizationId },
        select: { id: true, controlPlaneUserId: true },
      }),
    );
    expect(row?.id).toBe(orchUserId);
    expect(row?.controlPlaneUserId).toBe(orchUserId);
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
  });

  it("password login → /me → refresh → logout → PIN after PK = orchestrator id", async () => {
    const loginCtl = new AuthLoginController();
    const meCtl = new AuthMeController();
    const logoutCtl = new AuthLogoutController();
    const terminalCtl = new AuthTerminalController();
    const pinCtl = new AuthPinController();

    const loginWrap = nestRes();
    await loginCtl.post_0(
      nestReq({
        body: { login: managerLogin, password: MANAGER_PASSWORD, orgNo },
      }) as never,
      loginWrap.res as never,
    );
    if (loginWrap.statusCode() !== 200) {
      throw new Error(`login failed: ${JSON.stringify(loginWrap.json())}`);
    }
    const accessCookie = loginWrap.cookies[authCookieName()];
    expect(accessCookie).toBeTruthy();

    const meWrap = nestRes();
    await meCtl.get_0(
      nestReq({ cookies: { [authCookieName()]: accessCookie } }) as never,
      meWrap.res as never,
    );
    expect(meWrap.statusCode()).toBe(200);
    const meBody = meWrap.json() as { id?: string; organizationId?: string; login?: string };
    expect(meBody.organizationId).toBe(organizationId);
    expect(meBody.id).toBe(orchUserId);
    expect(meBody.login).toBe(managerLogin);

    const refresh = await signSatelliteRefreshToken({
      sub: orchUserId,
      organizationId,
      sessionVersion: 0,
    });
    const refreshName = satelliteStaffRefreshCookieName(SAT_STAFF_SERVICE);
    const refreshWrap = nestRes();
    const refreshOut = await handleSatelliteStaffRefreshRequest({
      req: { headers: { cookie: `${refreshName}=${refresh}` } },
      res: refreshWrap.res as never,
      service: SAT_STAFF_SERVICE,
      loadUserForRefresh: async (sub, orgId) => {
        if (!orgId) return null;
        const row = await runWithSatelliteTenant({ organizationId: orgId }, async () =>
          prisma.user.findFirst({
            where: {
              organizationId: orgId,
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
            organizationId: orgId,
            permissions: [],
          },
        };
      },
    });
    expect(refreshOut.ok).toBe(true);

    const bindWrap = nestRes();
    await terminalCtl.post_1(
      nestReq({
        body: {
          outletId,
          login: managerLogin,
          password: MANAGER_PASSWORD,
          orgNo,
        },
        cookies: { [authCookieName()]: accessCookie },
      }) as never,
      bindWrap.res as never,
    );
    if (bindWrap.statusCode() !== 200) {
      throw new Error(`terminal bind failed: ${JSON.stringify(bindWrap.json())}`);
    }
    const terminalToken = bindWrap.cookies[TERMINAL_COOKIE];
    expect(terminalToken).toBeTruthy();

    const pinWrap = nestRes();
    await pinCtl.post_0(
      nestReq({
        body: { staffId: staffRosterId, pin: WAITER_PIN },
        cookies: { [TERMINAL_COOKIE]: terminalToken },
      }) as never,
      pinWrap.res as never,
    );
    expect(pinWrap.statusCode()).toBe(200);
    const pinSession = pinWrap.cookies[authCookieName()];
    expect(pinSession).toBeTruthy();

    const logoutWrap = nestRes();
    await logoutCtl.post_0(
      nestReq({ cookies: { [authCookieName()]: pinSession } }) as never,
      logoutWrap.res as never,
    );
    expect(logoutWrap.statusCode()).toBe(200);
  });
});