/**
 * Real Postgres + kit tenant extension + ALS (process bind cleared).
 * Nest controllers with real session cookies (no mocked getSatelliteSession).
 */
import "reflect-metadata";
import { randomUUID } from "node:crypto";
import "@/lib/sat-bff-config";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import {
  satelliteStaffAccessCookieName,
  satelliteStaffRefreshCookieName,
} from "@era/satellite-kit/auth/satellite-staff-cookie-names";
import {
  clearStaffSessionRevocationsForTests,
  resolveStaffSessionRevocationRedisUrl,
} from "@era/satellite-kit/auth/staff-session-revocation";
import { signSatelliteSession } from "@era/satellite-kit/auth/session";
import { signSatelliteRefreshToken } from "@era/satellite-kit/auth/satellite-staff-refresh";
import { clearProcessOrganizationBind } from "@era/satellite-kit/tenancy/organization-bind-runtime";
import { runWithSatelliteTenant } from "@era/satellite-kit/tenancy/satellite-tenant-context";
import {
  resetRuntimeConfigMemoryForTests,
  setRuntimeConfigMemory,
} from "@era/satellite-kit/tenancy/runtime-config-memory";
import {
  clearLoginOrgNoCacheForTests,
  upsertLoginOrgNo,
} from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { ensureSystemRoles } from "@/lib/auth/ensure-system-retail-roles";
import { OWNER_ROLE_CODE } from "@/lib/auth/permission-check";
import { ALL_PERMISSIONS } from "@/lib/auth/permissions";
import { AuthLoginController } from "../../nest/native/controllers/auth_login";
import { AuthLogoutController } from "../../nest/native/controllers/auth_logout";
import { AuthRefreshController } from "../../nest/native/controllers/auth_refresh";
import { AuthSsoExchangeController } from "../../nest/native/controllers/auth_sso_exchange";
import { LocaleController } from "../../nest/native/controllers/locale";
import { EventsDispatchController } from "../../nest/native/controllers/events_dispatch";
import { ImportController } from "../../nest/native/controllers/import";
import { AdminOutletsController } from "../../nest/native/controllers/admin_outlets";
import { InternalV1WorkforceRolesController } from "../../nest/native/controllers/internal_v1_workforce_roles";
import { KitApiController } from "../../nest/kit-api.controller";

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CP_A = "00000000-0000-4000-8000-00000000a001";
const CP_B = "00000000-0000-4000-8000-00000000b002";
const ORG_NO_A = 104221;
const ORG_NO_B = 204222;

const accessCookieName = () => satelliteStaffAccessCookieName(SAT_STAFF_SERVICE);

const orchUsers = new Map<string, { orgId: string; cpId: string; sessionVersion: number }>();

jest.mock("@/lib/retail-module-gate", () => ({
  requireRetailSatellite: jest.fn(async () => undefined),
}));

jest.mock("@era/satellite-kit/billing/gate", () => ({
  assertSatelliteBillingAllows: jest.fn(async () => undefined),
  isSatelliteBillingBlockedError: () => false,
}));

jest.mock("@era/satellite-kit/billing/status-route", () => ({
  readBillingStatusFrom: jest.fn(async () => ({
    status: 200,
    body: { status: "ACTIVE" },
    headers: {},
  })),
}));

jest.mock("@era/satellite-kit", () => {
  const actual = jest.requireActual("@era/satellite-kit");
  return {
    ...actual,
    authenticateUnifiedIndustryStaffLogin: jest.fn(
      async (input: {
        body: unknown;
        prisma: { user: { findFirst: (args: unknown) => Promise<{ id: string } | null> } };
      }) => {
        const body = input.body as { login?: string; orgNo?: string };
        const login = String(body.login ?? "").trim();
        const row = orchUsers.get(login);
        if (!row) {
          return { ok: false as const, status: 401, error: "Invalid credentials" };
        }
        const user = await actual.runWithSatelliteTenant({ organizationId: row.orgId }, async () =>
          input.prisma.user.findFirst({
            where: { organizationId: row.orgId, login },
          }),
        );
        if (!user) {
          return { ok: false as const, status: 401, error: "Invalid credentials" };
        }
        return {
          ok: true as const,
          organizationId: row.orgId,
          orchestratorUserId: row.cpId,
          sessionVersion: 0,
          user: { id: user.id },
        };
      },
    ),
  };
});

jest.mock("@era/satellite-kit/auth/orchestrator-staff-auth", () => ({
  verifyStaffCredentialsWithOrchestrator: jest.fn(
    async (input: { login?: string; password?: string }) => {
      const login = String(input.login ?? "").trim();
      const row = orchUsers.get(login);
      if (!row) throw new Error("Invalid credentials");
      return { userId: row.cpId, sessionVersion: row.sessionVersion };
    },
  ),
  orchestratorStaffAuthClientFromEnv: jest.fn(() => ({
    controlPlaneBaseUrl: "http://127.0.0.1:4000",
    serviceToken: "integration-test-token-16ch", // secrets-scan:allow integration mock S2S token fixture
  })),
  resolveOrchestratorStaffUserIdByEmail: jest.fn(async () => ({
    userId: CP_A,
    sessionVersion: 0,
  })),
}));

type Seed = {
  userId: string;
  login: string;
  outletCode: string;
};

function nestReq(init: {
  method?: string;
  path?: string;
  body?: unknown;
  cookies?: Record<string, string>;
  headers?: Record<string, string>;
}) {
  const path = init.path ?? "/";
  const cookieParts = Object.entries(init.cookies ?? {}).map(
    ([k, v]) => `${k}=${encodeURIComponent(v)}`,
  );
  const cookieHeader = cookieParts.join("; ");
  const headers: Record<string, string> = { ...init.headers };
  if (cookieHeader) headers.cookie = cookieHeader;
  return {
    body: init.body,
    headers,
    params: {},
    method: init.method ?? "GET",
    url: path,
    originalUrl: path,
    get(name: string) {
      const key = name.toLowerCase();
      if (key === "cookie") return cookieHeader || undefined;
      return headers[name] ?? headers[key];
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
    headersSent: false,
  };
  return {
    res,
    statusCode: () => statusCode,
    json: () => payload,
    cookies,
  };
}

async function seedOrg(organizationId: string, tag: string, orgNo: number, cpId: string): Promise<Seed> {
  clearLoginOrgNoCacheForTests();
  upsertLoginOrgNo(orgNo, organizationId);
  return runWithSatelliteTenant({ organizationId }, async () => {
    await ensureSystemRoles(prisma, organizationId);
    const ownerRole = await prisma.role.findFirst({
      where: { organizationId, code: OWNER_ROLE_CODE },
    });
    if (!ownerRole) throw new Error("owner role missing");
    const login = `owner-${tag}`;
    orchUsers.set(login, { orgId: organizationId, cpId, sessionVersion: 0 });
    const user =
      (await prisma.user.findFirst({ where: { organizationId, login } })) ??
      (await prisma.user.create({
        data: {
          organizationId,
          login,
          fullName: `Owner ${tag}`,
          status: "ACTIVE",
          roleId: ownerRole.id,
          controlPlaneUserId: cpId,
          sessionVersion: 0,
          passwordHash: "integration-placeholder", // secrets-scan:allow integration fixture password hash
        },
      }));
    const tenant = await prisma.tenant.upsert({
      where: { organizationId_code: { organizationId, code: "default" } },
      create: { organizationId, code: "default", name: "Default" },
      update: {},
    });
    const outletCode = `OUT-${tag}`;
    await prisma.outlet.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: outletCode } },
      create: {
        organizationId,
        tenantId: tenant.id,
        code: outletCode,
        name: `Shop ${tag}`,
      },
      update: {},
    });
    return { userId: user.id, login, outletCode };
  });
}

async function accessCookie(organizationId: string, seed: Seed, cpId: string): Promise<string> {
  return signSatelliteSession({
    sub: cpId,
    login: seed.login,
    role: OWNER_ROLE_CODE,
    fullName: `Owner ${organizationId.slice(0, 8)}`,
    organizationId,
    isOwner: true,
    permissions: [...ALL_PERMISSIONS],
    sessionVersion: 0,
  });
}

describe("retail SHARED auth tenant (integration)", () => {
  const prevAuth = process.env.AUTH_JWT_SECRET;
  const prevBridge = process.env.SATELLITE_BRIDGE_SECRET;
  const prevEventTok = process.env.SATELLITE_EVENT_SERVICE_TOKEN;
  const prevUnlock = process.env.ERA_DEV_UNLOCK_ALL_MODULES;
  let seedA: Seed;
  let seedB: Seed;
  let cookieA: string;
  let cookieB: string;

  beforeAll(async () => {
    process.env.AUTH_JWT_SECRET = "test-secret-at-least-16-chars"; // secrets-scan:allow test fixture AUTH_JWT_SECRET
    process.env.SATELLITE_BRIDGE_SECRET = "integration-bridge-secret-16"; // secrets-scan:allow integration fixture bridge secret
    process.env.SATELLITE_EVENT_SERVICE_TOKEN =
      "integration-event-token-16ch"; // secrets-scan:allow integration fixture event token
    process.env.ERA_DEV_UNLOCK_ALL_MODULES = "1";
    resetRuntimeConfigMemoryForTests();
    setRuntimeConfigMemory({ deploymentTopology: "SHARED" });
    clearProcessOrganizationBind();
    seedA = await seedOrg(ORG_A, "a", ORG_NO_A, CP_A);
    seedB = await seedOrg(ORG_B, "b", ORG_NO_B, CP_B);
    cookieA = await accessCookie(ORG_A, seedA, CP_A);
    cookieB = await accessCookie(ORG_B, seedB, CP_B);
  });

  afterAll(async () => {
    if (prevAuth === undefined) delete process.env.AUTH_JWT_SECRET;
    else process.env.AUTH_JWT_SECRET = prevAuth;
    if (prevBridge === undefined) delete process.env.SATELLITE_BRIDGE_SECRET;
    else process.env.SATELLITE_BRIDGE_SECRET = prevBridge;
    if (prevEventTok === undefined) delete process.env.SATELLITE_EVENT_SERVICE_TOKEN;
    else process.env.SATELLITE_EVENT_SERVICE_TOKEN = prevEventTok;
    if (prevUnlock === undefined) delete process.env.ERA_DEV_UNLOCK_ALL_MODULES;
    else process.env.ERA_DEV_UNLOCK_ALL_MODULES = prevUnlock;
    resetRuntimeConfigMemoryForTests();
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    clearProcessOrganizationBind();
    clearLoginOrgNoCacheForTests();
    clearStaffSessionRevocationsForTests();
    upsertLoginOrgNo(ORG_NO_A, ORG_A);
    upsertLoginOrgNo(ORG_NO_B, ORG_B);
    cookieA = await accessCookie(ORG_A, seedA, CP_A);
    cookieB = await accessCookie(ORG_B, seedB, CP_B);
  });

  async function postLogin(body: unknown, cookies?: Record<string, string>) {
    const ctl = new AuthLoginController();
    const wrap = nestRes();
    await ctl.post_0(
      nestReq({ method: "POST", path: "/api/auth/login", body, cookies }) as never,
      wrap.res as never,
    );
    return wrap;
  }

  it("password login works with and without a prior session cookie", async () => {
    const creds = {
      login: seedA.login,
      password: "integration-password-16", // secrets-scan:allow integration staff password fixture
      orgNo: String(ORG_NO_A),
    };
    const first = await postLogin(creds);
    expect(first.statusCode()).toBe(200);

    const second = await postLogin(creds, { [accessCookieName()]: cookieA });
    expect(second.statusCode()).toBe(200);

    const loginB = await postLogin(
      {
        login: seedB.login,
        password: "integration-password-16", // secrets-scan:allow integration staff password fixture
        orgNo: String(ORG_NO_B),
      },
      { [accessCookieName()]: cookieA },
    );
    expect(loginB.statusCode()).toBe(200);
  });

  it("public/auth/S2S routes do not 403 when a staff cookie is present", async () => {
    const cookies = { [accessCookieName()]: cookieA };
    const logoutOnly = await accessCookie(ORG_A, seedA, CP_A);

    const logoutCtl = new AuthLogoutController();
    const logoutWrap = nestRes();
    await logoutCtl.post_0(
      nestReq({
        method: "POST",
        path: "/api/auth/logout",
        cookies: { [accessCookieName()]: logoutOnly },
      }) as never,
      logoutWrap.res as never,
    );
    expect(logoutWrap.statusCode()).toBe(200);

    const localeCtl = new LocaleController();
    const localeWrap = nestRes();
    await localeCtl.post_0(
      nestReq({
        method: "POST",
        path: "/api/locale",
        body: { locale: "az" },
        cookies,
      }) as never,
      localeWrap.res as never,
    );
    expect(localeWrap.statusCode()).toBe(200);

    const ssoCtl = new AuthSsoExchangeController();
    const ssoWrap = nestRes();
    await ssoCtl.post_0(
      nestReq({
        method: "POST",
        path: "/api/auth/sso/exchange",
        body: {},
        cookies,
      }) as never,
      ssoWrap.res as never,
    );
    expect(ssoWrap.statusCode()).toBe(400);

    const kit = new KitApiController();
    const linksWrap = nestRes();
    await kit.platformLinks(
      nestReq({ path: "/api/public/platform-links", cookies }) as never,
      linksWrap.res as never,
    );
    expect(linksWrap.statusCode()).toBe(200);

    const billingWrap = nestRes();
    await kit.billing(
      nestReq({ path: "/api/platform/billing-status", cookies }) as never,
      billingWrap.res as never,
    );
    expect(billingWrap.statusCode()).toBe(200);

    const wfCtl = new InternalV1WorkforceRolesController();
    const wfWrap = nestRes();
    await wfCtl.get_0(
      nestReq({
        path: `/api/internal/v1/workforce/roles?organizationId=${ORG_B}`,
        headers: { "x-satellite-bridge-secret": process.env.SATELLITE_BRIDGE_SECRET! },
        cookies,
      }) as never,
      wfWrap.res as never,
    );
    expect(wfWrap.statusCode()).toBe(200);

    const eventsCtl = new EventsDispatchController();
    const evWrap = nestRes();
    await eventsCtl.post_0(
      nestReq({
        method: "POST",
        path: "/api/events/dispatch",
        body: { type: "SATELLITE_RETAIL_SALE_COMPLETED", payload: { amount: 1 } },
        headers: {
          authorization: `Bearer ${process.env.SATELLITE_EVENT_SERVICE_TOKEN}`,
          "x-era-organization-id": ORG_B,
        },
        cookies,
      }) as never,
      evWrap.res as never,
    );
    expect(evWrap.statusCode()).not.toBe(403);
  });

  it("import lists entities for owner session (Nest HTTP frame + grant)", async () => {
    const importCtl = new ImportController();
    const wrap = nestRes();
    await importCtl.get_0(
      nestReq({
        path: "/api/import",
        cookies: { [accessCookieName()]: cookieA },
      }) as never,
      wrap.res as never,
    );
    expect(wrap.statusCode()).toBe(200);
    expect(Array.isArray(wrap.json())).toBe(true);
  });

  it("isolates admin data per org under parallel sessions", async () => {
    const ctl = new AdminOutletsController();
    const wrapA = nestRes();
    await ctl.get_0(
      nestReq({
        path: "/api/admin/outlets",
        cookies: { [accessCookieName()]: cookieA },
      }) as never,
      wrapA.res as never,
    );
    expect(wrapA.statusCode()).toBe(200);
    const outletsA = (wrapA.json() as { outlets: { code: string }[] }).outlets.map((o) => o.code);
    expect(outletsA).toContain(seedA.outletCode);
    expect(outletsA).not.toContain(seedB.outletCode);

    const wrapB = nestRes();
    await ctl.get_0(
      nestReq({
        path: "/api/admin/outlets",
        cookies: { [accessCookieName()]: cookieB },
      }) as never,
      wrapB.res as never,
    );
    const outletsB = (wrapB.json() as { outlets: { code: string }[] }).outlets.map((o) => o.code);
    expect(outletsB).toContain(seedB.outletCode);
    expect(outletsB).not.toContain(seedA.outletCode);
  });

  it("events/dispatch requires x-era-organization-id when ALS has no org (DEDICATED, no header)", async () => {
    resetRuntimeConfigMemoryForTests();
    setRuntimeConfigMemory({ deploymentTopology: "DEDICATED" });
    clearProcessOrganizationBind();
    const eventsCtl = new EventsDispatchController();
    const wrap = nestRes();
    await eventsCtl.post_0(
      nestReq({
        method: "POST",
        path: "/api/events/dispatch",
        body: { type: "SATELLITE_RETAIL_SALE_COMPLETED", payload: {} },
        headers: {
          authorization: `Bearer ${process.env.SATELLITE_EVENT_SERVICE_TOKEN}`,
        },
      }) as never,
      wrap.res as never,
    );
    expect(wrap.statusCode()).toBe(400);
    const body = wrap.json() as { error?: string };
    expect(body.error).toMatch(/organizationId is not bound/);
    setRuntimeConfigMemory({ deploymentTopology: "SHARED" });
  });

  it("Redis logout revokes refresh replay; second session refresh still works", async () => {
    if (!resolveStaffSessionRevocationRedisUrl()) {
      return;
    }
    process.env.STAFF_SESSION_REVOCATION_REDIS = "1";
    const accessName = accessCookieName();
    const refreshName = satelliteStaffRefreshCookieName(SAT_STAFF_SERVICE);
    const sidA = randomUUID();
    const sidB = randomUUID();
    const accessA = await signSatelliteSession({
      sub: CP_A,
      sid: sidA,
      login: seedA.login,
      role: OWNER_ROLE_CODE,
      fullName: "Owner A",
      organizationId: ORG_A,
      isOwner: true,
      permissions: [...ALL_PERMISSIONS],
      sessionVersion: 0,
    });
    const refreshA = await signSatelliteRefreshToken({
      sub: CP_A,
      organizationId: ORG_A,
      sessionVersion: 0,
      sid: sidA,
    });
    const logoutCtl = new AuthLogoutController();
    const logoutWrap = nestRes();
    await logoutCtl.post_0(
      nestReq({
        method: "POST",
        path: "/api/auth/logout",
        cookies: { [accessName]: accessA, [refreshName]: refreshA },
      }) as never,
      logoutWrap.res as never,
    );
    expect(logoutWrap.statusCode()).toBe(200);

    const refreshCtl = new AuthRefreshController();
    const replayWrap = nestRes();
    await refreshCtl.post(
      nestReq({
        method: "POST",
        path: "/api/auth/refresh",
        cookies: { [refreshName]: refreshA },
      }) as never,
      replayWrap.res as never,
    );
    expect(replayWrap.statusCode()).toBe(401);

    const refreshB = await signSatelliteRefreshToken({
      sub: CP_B,
      organizationId: ORG_B,
      sessionVersion: 0,
      sid: sidB,
    });
    const okWrap = nestRes();
    await refreshCtl.post(
      nestReq({
        method: "POST",
        path: "/api/auth/refresh",
        cookies: { [refreshName]: refreshB },
      }) as never,
      okWrap.res as never,
    );
    expect(okWrap.statusCode()).toBe(200);
  });
});