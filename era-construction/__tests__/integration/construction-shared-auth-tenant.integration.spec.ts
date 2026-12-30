/**
 * SHARED tenancy with cleared process bind, two orgs on Postgres, Nest native controllers.
 */
import "reflect-metadata";
import "@/lib/sat-bff-config";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import {
  clearLoginOrgNoCacheForTests,
  runWithSatelliteTenant,
  upsertLoginOrgNo,
  satelliteStaffAccessCookieName,
  satelliteStaffRefreshCookieName,
  signSatelliteRefreshToken,
} from "@era/satellite-kit";
import { signSatelliteSession } from "@era/satellite-kit/auth/session";
import { clearProcessOrganizationBind } from "@era/satellite-kit/tenancy/organization-bind-runtime";
import {
  resetRuntimeConfigMemoryForTests,
  setRuntimeConfigMemory,
} from "@era/satellite-kit/tenancy/runtime-config-memory";
import { clearStaffSessionRevocationsForTests } from "@era/satellite-kit/auth/staff-session-revocation";
import type { StaffSession } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";
import { ensureSystemRoles } from "@/lib/auth/ensure-system-construction-roles";
import { OWNER_ROLE_CODE } from "@/lib/auth/permission-check";
import { ALL_PERMISSIONS } from "@/lib/auth/permissions";
import { AuthController } from "../../nest/native/controllers/auth.controller";
import { ConstructionStaffGuard } from "../../nest/native/guards/staff.guard";
import { CONSTRUCTION_SESSION_KEY } from "../../nest/native/session";
import { ProjectsController } from "../../nest/native/controllers/projects.controller";
import { IntegrationController } from "../../nest/native/controllers/integration.controller";
import { InternalController } from "../../nest/native/controllers/internal.controller";
import { EventsController } from "../../nest/native/controllers/events.controller";
import { LocaleController } from "../../nest/native/controllers/locale.controller";
import { HealthController } from "../../nest/native/controllers/health.controller";
import { KitApiController } from "../../nest/kit-api.controller";
import { loadConstructionAuditExemptCache } from "../../nest/native/controllers/audit-exempt.controller";

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ORG_NO_A = "104221";
const ORG_NO_B = "104222";
const CP_A = "00000000-0000-4000-8000-00000000a001";
const CP_B = "00000000-0000-4000-8000-00000000b002";
const SSO_SECRET = "test-sso-secret-16ch"; // secrets-scan:allow integration SSO fixture

const accessCookieName = () => satelliteStaffAccessCookieName(SAT_STAFF_SERVICE);

const orchUsers = new Map<string, { orgId: string; cpId: string; sessionVersion: number }>();

jest.mock("@/lib/construction-module-gate", () => ({
  requireConstructionSatellite: jest.fn(async () => undefined),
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
    publishToOrchestratorGateway: jest.fn(async () => ({ ok: true as const })),
  };
});

jest.mock("@era/satellite-kit/auth/orchestrator-staff-auth", () => ({
  resolveOrchestratorStaffUserIdByEmail: jest.fn(async () => ({
    userId: CP_A,
    sessionVersion: 0,
  })),
}));

type Seed = {
  userId: string;
  login: string;
  projectCode: string;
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
    getHeader() {
      return undefined;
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

async function seedOrg(organizationId: string, tag: string, orgNo: string, cpId: string): Promise<Seed> {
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
    await prisma.tenant.upsert({
      where: { organizationId_code: { organizationId, code: "default" } },
      create: { organizationId, code: "default", name: "Default" },
      update: {},
    });
    const projectCode = `PRJ-${tag}`;
    await prisma.project.upsert({
      where: { organizationId_code: { organizationId, code: projectCode } },
      create: {
        organizationId,
        code: projectCode,
        name: `Site ${tag}`,
      },
      update: {},
    });
    return { userId: user.id, login, projectCode };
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

function projectCodesFromList(body: unknown): string[] {
  const rows = Array.isArray(body) ? body : [];
  return rows.map((row) => String((row as { code?: string }).code ?? ""));
}

describe("construction SHARED auth tenant (integration)", () => {
  const prevAuth = process.env.AUTH_JWT_SECRET;
  const prevBridge = process.env.SATELLITE_BRIDGE_SECRET;
  const prevEventTok = process.env.SATELLITE_EVENT_SERVICE_TOKEN;
  const prevUnlock = process.env.ERA_DEV_UNLOCK_ALL_MODULES;
  const prevSso = process.env.ERA_SSO_SHARED_SECRET;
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
    process.env.ERA_SSO_SHARED_SECRET = SSO_SECRET;
    resetRuntimeConfigMemoryForTests();
    setRuntimeConfigMemory({ deploymentTopology: "SHARED", ssoSharedSecret: SSO_SECRET });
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
    if (prevSso === undefined) delete process.env.ERA_SSO_SHARED_SECRET;
    else process.env.ERA_SSO_SHARED_SECRET = prevSso;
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
    resetRuntimeConfigMemoryForTests();
    setRuntimeConfigMemory({ deploymentTopology: "SHARED", ssoSharedSecret: SSO_SECRET });
  });

  async function postLogin(body: unknown, cookies?: Record<string, string>) {
    const ctl = new AuthController();
    const wrap = nestRes();
    await ctl.login(
      nestReq({ method: "POST", path: "/api/auth/login", body, cookies }) as never,
      wrap.res as never,
      body,
    );
    return wrap;
  }

  it("password login works with and without a prior session cookie", async () => {
    const creds = {
      login: seedA.login,
      password: "integration-password-16", // secrets-scan:allow integration staff password fixture
      orgNo: ORG_NO_A,
    };
    expect((await postLogin(creds)).statusCode()).toBe(200);
    expect(
      (await postLogin(creds, { [accessCookieName()]: cookieA })).statusCode(),
    ).toBe(200);
    expect(
      (
        await postLogin(
          {
            login: seedB.login,
            password: "integration-password-16", // secrets-scan:allow integration staff password fixture
            orgNo: ORG_NO_B,
          },
          { [accessCookieName()]: cookieA },
        )
      ).statusCode(),
    ).toBe(200);
  });

  it("refresh with refresh-only cookie issues access token that passes /api/auth/me", async () => {
    const ctl = new AuthController();
    const refreshName = satelliteStaffRefreshCookieName(SAT_STAFF_SERVICE);
    const invalidWrap = nestRes();
    await ctl.refresh(
      nestReq({
        method: "POST",
        path: "/api/auth/refresh",
        cookies: { [refreshName]: "not-a-valid-refresh-token" },
      }) as never,
      invalidWrap.res as never,
    );
    expect(invalidWrap.statusCode()).not.toBe(403);

    const refreshToken = await signSatelliteRefreshToken({
      sub: CP_A,
      organizationId: ORG_A,
      sessionVersion: 0,
    });
    const refreshWrap = nestRes();
    await ctl.refresh(
      nestReq({
        method: "POST",
        path: "/api/auth/refresh",
        headers: { "x-era-pathname": "/api/auth/refresh", "x-era-method": "POST" },
        cookies: { [refreshName]: refreshToken },
      }) as never,
      refreshWrap.res as never,
    );
    expect(refreshWrap.statusCode()).toBe(200);
    const newAccess = refreshWrap.cookies[accessCookieName()];
    expect(newAccess).toBeTruthy();

    const meReq = nestReq({
      path: "/api/auth/me",
      headers: { "x-era-pathname": "/api/auth/me", "x-era-method": "GET" },
      cookies: { [accessCookieName()]: newAccess },
    });
    const guard = new ConstructionStaffGuard();
    await guard.canActivate({
      switchToHttp: () => ({ getRequest: () => meReq }),
    } as never);
    const session = (meReq as Record<string, unknown>)[CONSTRUCTION_SESSION_KEY] as StaffSession;
    const meBody = (await ctl.me(meReq as never, session as never)) as {
      organizationId: string;
    };
    expect(meBody.organizationId).toBe(ORG_A);
  });

  it("public/auth/S2S routes do not return permission-catalog 403 when a staff cookie is present", async () => {
    const cookies = { [accessCookieName()]: cookieA };

    const logoutCtl = new AuthController();
    const logoutWrap = nestRes();
    await logoutCtl.logout(
      nestReq({ method: "POST", path: "/api/auth/logout", cookies }) as never,
      logoutWrap.res as never,
    );
    expect(logoutWrap.statusCode()).toBe(200);

    const localeCtl = new LocaleController();
    const localeWrap = nestRes();
    await localeCtl.setLocale(localeWrap.res as never, { locale: "az" });
    expect(localeWrap.statusCode()).toBe(200);

    const healthCtl = new HealthController();
    expect(healthCtl.health()).toMatchObject({ ok: true });

    const kit = new KitApiController();
    const linksWrap = nestRes();
    await kit.platformLinks(
      nestReq({ path: "/api/public/platform-links", cookies }) as never,
      linksWrap.res as never,
    );
    expect(linksWrap.statusCode()).toBe(200);

    const wfCtl = new InternalController();
    const wfBody = await wfCtl.roles(
      nestReq({
        path: `/api/internal/v1/workforce/roles?organizationId=${ORG_B}`,
        headers: { "x-satellite-bridge-secret": process.env.SATELLITE_BRIDGE_SECRET! },
        cookies,
      }) as never,
      ORG_B,
    );
    expect(wfBody).toHaveProperty("roles");

    const eventsCtl = new EventsController();
    const evBody = await eventsCtl.dispatch(
      nestReq({
        method: "POST",
        path: "/api/events/dispatch",
        body: {
          type: "SATELLITE_CONSTRUCTION_PROGRESS_ACT_APPROVED",
          payload: {
            projectId: "proj-1",
            actId: "act-1",
            amountNet: 100,
            currency: "AZN",
          },
        },
        headers: {
          authorization: `Bearer ${process.env.SATELLITE_EVENT_SERVICE_TOKEN}`,
          "x-era-organization-id": ORG_B,
        },
        cookies,
      }) as never,
      {
        type: "SATELLITE_CONSTRUCTION_PROGRESS_ACT_APPROVED",
        payload: {
          projectId: "proj-1",
          actId: "act-1",
          amountNet: 100,
          currency: "AZN",
        },
      },
    );
    expect(evBody).toMatchObject({ ok: true });
  });

  it("isolates api/projects per org under parallel sessions", async () => {
    const ctl = new ProjectsController();
    const wrapA = nestRes();
    const reqA = nestReq({
      path: "/api/projects",
      cookies: { [accessCookieName()]: cookieA },
      headers: { "x-era-pathname": "/api/projects", "x-era-method": "GET" },
    });
    (reqA as { __constructionSession?: unknown }).__constructionSession = undefined;
    const sessionA = {
      sub: CP_A,
      login: seedA.login,
      role: OWNER_ROLE_CODE,
      organizationId: ORG_A,
      isOwner: true,
      permissions: [...ALL_PERMISSIONS],
    };
    const listA = await ctl.list(reqA as never, sessionA as never);
    const codesA = projectCodesFromList(listA);
    expect(codesA).toContain(seedA.projectCode);
    expect(codesA).not.toContain(seedB.projectCode);

    const reqB = nestReq({
      path: "/api/projects",
      cookies: { [accessCookieName()]: cookieB },
      headers: { "x-era-pathname": "/api/projects", "x-era-method": "GET" },
    });
    const sessionB = {
      sub: CP_B,
      login: seedB.login,
      role: OWNER_ROLE_CODE,
      organizationId: ORG_B,
      isOwner: true,
      permissions: [...ALL_PERMISSIONS],
    };
    const listB = await ctl.list(reqB as never, sessionB as never);
    const codesB = projectCodesFromList(listB);
    expect(codesB).toContain(seedB.projectCode);
    expect(codesB).not.toContain(seedA.projectCode);
  });

  it("audit-exempt startup cache loads all org rows without process bind", async () => {
    clearProcessOrganizationBind();
    await expect(loadConstructionAuditExemptCache()).resolves.toBeUndefined();
  });

  it("events/dispatch requires x-era-organization-id when topology is DEDICATED and ALS has no org", async () => {
    resetRuntimeConfigMemoryForTests();
    setRuntimeConfigMemory({ deploymentTopology: "DEDICATED", ssoSharedSecret: SSO_SECRET });
    clearProcessOrganizationBind();
    const eventsCtl = new EventsController();
    await expect(
      eventsCtl.dispatch(
        nestReq({
          method: "POST",
          path: "/api/events/dispatch",
          body: {
          type: "SATELLITE_CONSTRUCTION_PROGRESS_ACT_APPROVED",
          payload: {
            projectId: "proj-1",
            actId: "act-1",
            amountNet: 100,
            currency: "AZN",
          },
        },
          headers: {
            authorization: `Bearer ${process.env.SATELLITE_EVENT_SERVICE_TOKEN}`,
          },
        }) as never,
        {
        type: "SATELLITE_CONSTRUCTION_PROGRESS_ACT_APPROVED",
        payload: {
          projectId: "proj-1",
          actId: "act-1",
          amountNet: 100,
          currency: "AZN",
        },
      },
      ),
    ).rejects.toMatchObject({ getStatus: expect.any(Function) });
  });

  it("unconfigured topology keeps login when org comes from verified auth payload only", async () => {
    resetRuntimeConfigMemoryForTests();
    setRuntimeConfigMemory({});
    clearProcessOrganizationBind();
    const login = await postLogin({
      login: seedA.login,
      password: "integration-password-16", // secrets-scan:allow integration staff password fixture
      orgNo: ORG_NO_A,
    });
    expect(login.statusCode()).toBe(200);
  });

  it("staff-provision rejects missing bridge secret (not permission-catalog 403)", async () => {
    const ctl = new IntegrationController();
    await expect(
      ctl.provision(
        nestReq({
          method: "POST",
          path: "/api/integration/staff-provision",
          body: { organizationId: ORG_A },
        }) as never,
        { organizationId: ORG_A },
      ),
    ).rejects.toMatchObject({ getStatus: expect.any(Function) });
  });
});