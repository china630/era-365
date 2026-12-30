/**
 * SHARED tenancy with cleared process bind, two orgs on Postgres, Nest generated routes.
 */
import express from "express";
import { createHmac, randomUUID } from "crypto";
import {
  authCookieName,
  runWithSatelliteTenant,
  upsertLoginOrgNo,
  clearLoginOrgNoCacheForTests,
  resolveVerifiedSsoFinanceRole,
  fetchPoolOrganizationIdsFromOrch,
  publishToOrchestratorGateway,
} from "@era/satellite-kit";
import { SATELLITE_AUTO_WORK_ORDER_COMPLETED } from "@era/contracts";
import { clearProcessOrganizationBind } from "@era/satellite-kit/tenancy/organization-bind-runtime";
import {
  resetRuntimeConfigMemoryForTests,
  setRuntimeConfigMemory,
} from "@era/satellite-kit/tenancy/runtime-config-memory";
import { prisma } from "@/lib/prisma";
import { ensureSystemRoles } from "@/lib/auth/ensure-system-auto-roles";
import { OWNER_ROLE_CODE } from "@/lib/auth/permission-check";
import { ALL_PERMISSIONS } from "@/lib/auth/permissions";

jest.mock("@/lib/auto-module-gate", () => ({
  requireAutoSatellite: jest.fn(async () => undefined),
  IndustryModuleInactiveError: class IndustryModuleInactiveError extends Error {},
}));

jest.mock("@era/satellite-kit/auth/orchestrator-staff-auth", () => ({
  verifyStaffCredentialsWithOrchestrator: jest.fn(),
  orchestratorStaffAuthClientFromEnv: jest.fn(() => ({
    controlPlaneBaseUrl: "http://127.0.0.1:4000",
    serviceToken: "integration-test-token-16ch", // secrets-scan:allow integration mock S2S token fixture
  })),
  resolveOrchestratorStaffUserIdByEmail: jest.fn(),
}));

jest.mock("@era/satellite-kit", () => {
  const actual = jest.requireActual("@era/satellite-kit");
  const staffAuth = jest.requireMock("@era/satellite-kit/auth/orchestrator-staff-auth");
  return {
    ...actual,
    ...staffAuth,
    fetchPoolOrganizationIdsFromOrch: jest.fn(async () => []),
    publishToOrchestratorGateway: jest.fn(async () => ({ ok: true as const })),
  };
});

import {
  verifyStaffCredentialsWithOrchestrator,
  resolveOrchestratorStaffUserIdByEmail,
} from "@era/satellite-kit";
import { registerAutoRoutes } from "../../nest/generated/register";
import { registerKitRoutes } from "../../nest/kit-routes";

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ORG_NO_A = "104331";
const ORG_NO_B = "104332";
const CP_A = "00000000-0000-4000-8000-00000000a001";
const CP_B = "00000000-0000-4000-8000-00000000b002";
const SSO_SECRET = "test-sso-secret-16ch"; // secrets-scan:allow integration SSO fixture

function resolveIntegrationDatabaseUrl(): string | null {
  const direct = process.env.AUTO_INTEGRATION_DATABASE_URL?.trim();
  if (direct) return direct;
  const base = process.env.DATABASE_URL?.trim();
  if (!base) return null;
  try {
    const url = new URL(base);
    url.pathname = "/era_auto_service_isolated_ci";
    return url.toString();
  } catch {
    return null;
  }
}

const integrationDbUrl = resolveIntegrationDatabaseUrl();
const describePg = integrationDbUrl ? describe : describe.skip;

function signSso(
  email: string,
  organizationId: string,
  expiresAt: number,
  financeRole: string,
  jti: string,
) {
  const payload = `${email}|${organizationId}|${expiresAt}|${financeRole}|${jti}`;
  return createHmac("sha256", SSO_SECRET).update(payload).digest("hex");
}

type Seed = {
  userId: string;
  login: string;
  email: string;
  vehiclePlate: string;
};

function vehiclePlates(body: unknown): string[] {
  const rows = Array.isArray(body) ? body : [];
  return rows.map((v) => String((v as { plate: string }).plate));
}

async function passwordLoginSession(
  baseUrl: string,
  orgNo: string,
  login: string,
  email: string,
  cpUserId: string,
  extraCookie?: string,
): Promise<string> {
  (verifyStaffCredentialsWithOrchestrator as jest.Mock).mockResolvedValue({
    userId: cpUserId,
    email,
    sessionVersion: 0,
    memberships: [],
    active: {
      organizationId: orgNo === ORG_NO_A ? ORG_A : ORG_B,
      role: "OWNER",
      roles: ["OWNER"],
      isOwner: true,
      permissions: [],
      financeRole: null,
    },
  });
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (extraCookie) headers.cookie = `${authCookieName()}=${extraCookie}`;
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      login,
      password: "x", // secrets-scan:allow integration mock password (orchestrator verify is mocked)
      orgNo,
    }),
  });
  const loginText = await loginRes.text();
  if (loginRes.status !== 200) {
    throw new Error(`login failed: ${loginRes.status} ${loginText}`);
  }
  const setCookie = loginRes.headers.get("set-cookie") ?? "";
  const session = setCookie.match(new RegExp(`${authCookieName()}=([^;]+)`))?.[1];
  if (!session) throw new Error("login did not set session cookie");
  return session;
}

async function seedOrg(
  organizationId: string,
  suffix: string,
  cpUserId: string | null,
): Promise<Seed> {
  return runWithSatelliteTenant({ organizationId }, async () => {
    await ensureSystemRoles(prisma, organizationId);
    const owner = await prisma.role.findFirst({
      where: { organizationId, code: OWNER_ROLE_CODE },
    });
    if (!owner) throw new Error("owner role missing");
    const emailLocal = `owner-${suffix}`;
    const email = `${emailLocal}@example.com`;
    const login = cpUserId == null && suffix === "b" ? `sso_${emailLocal}` : `owner-${suffix}`;
    const user = await prisma.user.upsert({
      where: { organizationId_login: { organizationId, login } },
      create: {
        organizationId,
        login,
        email,
        fullName: `Owner ${suffix}`,
        passwordHash: "unused-unified-login",
        roleId: owner.id,
        status: "ACTIVE",
        ...(cpUserId ? { controlPlaneUserId: cpUserId } : {}),
        sessionVersion: 0,
      },
      update: {
        ...(cpUserId ? { controlPlaneUserId: cpUserId } : {}),
        status: "ACTIVE",
        roleId: owner.id,
        email,
      },
    });
    const plate = `10-AA-${suffix.toUpperCase()}`;
    await prisma.customerVehicle.deleteMany({ where: { organizationId, plate } });
    await prisma.customerVehicle.create({
      data: { organizationId, plate, customerName: `Cust ${suffix}` },
    });
    return { userId: user.id, login, email, vehiclePlate: plate };
  });
}

describePg("auto-service SHARED auth tenant (integration)", () => {
  const prevAuth = process.env.AUTH_JWT_SECRET;
  const prevSso = process.env.ERA_SSO_SHARED_SECRET;
  const prevUnlock = process.env.ERA_DEV_UNLOCK_ALL_MODULES;
  const prevBridge = process.env.SATELLITE_BRIDGE_SECRET;
  const prevEventTok = process.env.SATELLITE_EVENT_SERVICE_TOKEN;
  const prevCron = process.env.PLATFORM_CRON_SECRET;
  const prevDb = process.env.DATABASE_URL;
  let seedA: Seed;
  let seedB: Seed;
  let base = "";
  let closer: () => void;

  beforeAll(async () => {
    if (integrationDbUrl) process.env.DATABASE_URL = integrationDbUrl;
    process.env.AUTH_JWT_SECRET = "test-auth-secret-16ch"; // secrets-scan:allow test fixture
    process.env.ERA_SSO_SHARED_SECRET = SSO_SECRET;
    process.env.ERA_DEV_UNLOCK_ALL_MODULES = "1";
    process.env.SATELLITE_BRIDGE_SECRET = "integration-bridge-secret-16"; // secrets-scan:allow integration fixture
    process.env.SATELLITE_EVENT_SERVICE_TOKEN =
      "integration-event-token-16ch"; // secrets-scan:allow integration fixture
    process.env.PLATFORM_CRON_SECRET = "integration-cron-secret-16"; // secrets-scan:allow integration fixture
    resetRuntimeConfigMemoryForTests();
    setRuntimeConfigMemory({ deploymentTopology: "SHARED", ssoSharedSecret: SSO_SECRET });
    clearProcessOrganizationBind();
    clearLoginOrgNoCacheForTests();
    upsertLoginOrgNo(ORG_NO_A, ORG_A);
    upsertLoginOrgNo(ORG_NO_B, ORG_B);
    (fetchPoolOrganizationIdsFromOrch as jest.Mock).mockResolvedValue([ORG_A, ORG_B]);

    seedA = await seedOrg(ORG_A, "a", CP_A);
    seedB = await seedOrg(ORG_B, "b", CP_B);

    const router = express.Router();
    router.use(express.json());
    registerAutoRoutes(router as never);
    registerKitRoutes(router);
    const app = express();
    app.use(router);
    await new Promise<void>((resolve, reject) => {
      const server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        if (!addr || typeof addr === "string") {
          reject(new Error("no listen address"));
          return;
        }
        base = `http://127.0.0.1:${addr.port}`;
        closer = () => server.close();
        resolve();
      });
    });
  });

  afterAll(async () => {
    closer?.();
    if (prevDb === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDb;
    if (prevAuth === undefined) delete process.env.AUTH_JWT_SECRET;
    else process.env.AUTH_JWT_SECRET = prevAuth;
    if (prevSso === undefined) delete process.env.ERA_SSO_SHARED_SECRET;
    else process.env.ERA_SSO_SHARED_SECRET = prevSso;
    if (prevUnlock === undefined) delete process.env.ERA_DEV_UNLOCK_ALL_MODULES;
    else process.env.ERA_DEV_UNLOCK_ALL_MODULES = prevUnlock;
    if (prevBridge === undefined) delete process.env.SATELLITE_BRIDGE_SECRET;
    else process.env.SATELLITE_BRIDGE_SECRET = prevBridge;
    if (prevEventTok === undefined) delete process.env.SATELLITE_EVENT_SERVICE_TOKEN;
    else process.env.SATELLITE_EVENT_SERVICE_TOKEN = prevEventTok;
    if (prevCron === undefined) delete process.env.PLATFORM_CRON_SECRET;
    else process.env.PLATFORM_CRON_SECRET = prevCron;
    resetRuntimeConfigMemoryForTests();
    await prisma.$disconnect();
  });

  beforeEach(() => {
    clearProcessOrganizationBind();
    clearLoginOrgNoCacheForTests();
    upsertLoginOrgNo(ORG_NO_A, ORG_A);
    upsertLoginOrgNo(ORG_NO_B, ORG_B);
    jest.clearAllMocks();
    (fetchPoolOrganizationIdsFromOrch as jest.Mock).mockResolvedValue([ORG_A, ORG_B]);
    (publishToOrchestratorGateway as jest.Mock).mockResolvedValue({ ok: true });
  });

  it("password login binds tenant and lists only that org vehicles", async () => {
    const session = await passwordLoginSession(base, ORG_NO_A, seedA.login, seedA.email, CP_A);

    const vehiclesRes = await fetch(`${base}/api/vehicles`, {
      headers: {
        cookie: `${authCookieName()}=${session}`,
        "x-era-pathname": "/api/vehicles",
        "x-era-method": "GET",
      },
    });
    expect(vehiclesRes.status).toBe(200);
    const plates = vehiclePlates(await vehiclesRes.json());
    expect(plates).toContain(seedA.vehiclePlate);
    expect(plates).not.toContain(seedB.vehiclePlate);
  });

  it("SSO exchange scopes vehicles to org B", async () => {
    await runWithSatelliteTenant({ organizationId: ORG_B }, async () => {
      const owner = await prisma.role.findFirst({
        where: { organizationId: ORG_B, code: OWNER_ROLE_CODE },
      });
      if (!owner) throw new Error("owner role missing");
      const ssoLogin = `sso_${seedB.email.split("@")[0]}`;
      await prisma.user.upsert({
        where: { organizationId_login: { organizationId: ORG_B, login: ssoLogin } },
        create: {
          organizationId: ORG_B,
          login: ssoLogin,
          email: seedB.email,
          fullName: "Owner B SSO",
          passwordHash: "unused-unified-login",
          roleId: owner.id,
          status: "ACTIVE",
          sessionVersion: 0,
        },
        update: { status: "ACTIVE", roleId: owner.id, controlPlaneUserId: null },
      });
    });
    const cpB = randomUUID();
    (resolveOrchestratorStaffUserIdByEmail as jest.Mock).mockResolvedValue({
      userId: cpB,
      sessionVersion: 0,
    });
    const expiresAt = Math.floor(Date.now() / 1000) + 300;
    const jti = `integration-jti-${randomUUID()}`;
    const signature = signSso(seedB.email, ORG_B, expiresAt, "OWNER", jti);
    expect(
      resolveVerifiedSsoFinanceRole({
        email: seedB.email,
        organizationId: ORG_B,
        expiresAt,
        signature,
        financeRole: "OWNER",
        jti,
      }),
    ).toBe("OWNER");
    const ssoRes = await fetch(`${base}/api/auth/sso/exchange`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: seedB.email,
        fullName: "Owner B",
        organizationId: ORG_B,
        expiresAt,
        signature,
        financeRole: "OWNER",
        jti,
      }),
    });
    expect(ssoRes.status).toBe(200);
    const cookie = ssoRes.headers.get("set-cookie") ?? "";
    const session = cookie.match(new RegExp(`${authCookieName()}=([^;]+)`))?.[1];
    expect(session).toBeTruthy();

    const vehiclesRes = await fetch(`${base}/api/vehicles`, {
      headers: {
        cookie: `${authCookieName()}=${session}`,
        "x-era-pathname": "/api/vehicles",
        "x-era-method": "GET",
      },
    });
    expect(vehiclesRes.status).toBe(200);
    const plates = vehiclePlates(await vehiclesRes.json());
    expect(plates).toContain(seedB.vehiclePlate);
    expect(plates).not.toContain(seedA.vehiclePlate);
  });

  it("does not return permission-catalog 403 on auth/kit routes when a valid session cookie is present", async () => {
    const session = await passwordLoginSession(base, ORG_NO_A, seedA.login, seedA.email, CP_A);
    const cookieHeader = `${authCookieName()}=${session}`;

    const relogin = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: cookieHeader },
      body: JSON.stringify({
        login: seedA.login,
        password: "x", // secrets-scan:allow integration mock password
        orgNo: ORG_NO_A,
      }),
    });
    expect(relogin.status).toBe(200);

    const logout = await fetch(`${base}/api/auth/logout`, {
      method: "POST",
      headers: { cookie: cookieHeader },
    });
    expect(logout.status).toBe(200);

    const health = await fetch(`${base}/api/health`, { headers: { cookie: cookieHeader } });
    expect(health.status).toBe(200);

    const platformLinks = await fetch(`${base}/api/public/platform-links`, {
      headers: { cookie: cookieHeader },
    });
    expect(platformLinks.status).not.toBe(403);
  });

  it("events/dispatch uses x-era-organization-id in SHARED", async () => {
    const session = await passwordLoginSession(base, ORG_NO_A, seedA.login, seedA.email, CP_A);
    const evRes = await fetch(`${base}/api/events/dispatch`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${process.env.SATELLITE_EVENT_SERVICE_TOKEN}`,
        "x-era-organization-id": ORG_B,
        cookie: `${authCookieName()}=${session}`,
      },
      body: JSON.stringify({
        type: SATELLITE_AUTO_WORK_ORDER_COMPLETED,
        payload: {
          workOrderId: "wo-int-1",
          laborAmount: 1,
          partsAmount: 0,
          currency: "AZN",
        },
      }),
    });
    expect(evRes.status).toBe(200);
    expect(publishToOrchestratorGateway).toHaveBeenCalled();
  });

  it("workforce roles returns org-scoped role codes with bridge secret", async () => {
    const res = await fetch(
      `${base}/api/internal/v1/workforce/roles?organizationId=${ORG_A}`,
      {
        headers: { "x-satellite-bridge-secret": process.env.SATELLITE_BRIDGE_SECRET! },
      },
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { roles: { code: string }[] };
    expect(body.roles.length).toBeGreaterThan(0);
  });

  it("cron service-due iterates orchestrator pool and ignores staff cookie org bind", async () => {
    const session = await passwordLoginSession(base, ORG_NO_A, seedA.login, seedA.email, CP_A);
    const cronRes = await fetch(`${base}/api/cron/service-due`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${process.env.PLATFORM_CRON_SECRET}`,
        cookie: `${authCookieName()}=${session}`,
      },
    });
    expect(cronRes.status).toBe(200);
    const body = (await cronRes.json()) as { byOrganization?: unknown[] };
    expect(Array.isArray(body.byOrganization)).toBe(true);
    expect(fetchPoolOrganizationIdsFromOrch).toHaveBeenCalled();
  });

  it("parallel vehicle reads stay isolated per session", async () => {
    const sessionA = await passwordLoginSession(base, ORG_NO_A, seedA.login, seedA.email, CP_A);
    const sessionB = await passwordLoginSession(base, ORG_NO_B, seedB.login, seedB.email, CP_B);
    const [resA, resB] = await Promise.all([
      fetch(`${base}/api/vehicles`, {
        headers: {
          cookie: `${authCookieName()}=${sessionA}`,
          "x-era-pathname": "/api/vehicles",
          "x-era-method": "GET",
        },
      }),
      fetch(`${base}/api/vehicles`, {
        headers: {
          cookie: `${authCookieName()}=${sessionB}`,
          "x-era-pathname": "/api/vehicles",
          "x-era-method": "GET",
        },
      }),
    ]);
    expect(resA.status).toBe(200);
    expect(resB.status).toBe(200);
    const platesA = vehiclePlates(await resA.json());
    const platesB = vehiclePlates(await resB.json());
    expect(platesA).toContain(seedA.vehiclePlate);
    expect(platesA).not.toContain(seedB.vehiclePlate);
    expect(platesB).toContain(seedB.vehiclePlate);
    expect(platesB).not.toContain(seedA.vehiclePlate);
  });

  it("DEDICATED cron uses process-bound organization only", async () => {
    setRuntimeConfigMemory({ deploymentTopology: "DEDICATED", ssoSharedSecret: SSO_SECRET });
    const prevBind = process.env.ERA_SATELLITE_ORGANIZATION_ID;
    process.env.ERA_SATELLITE_ORGANIZATION_ID = ORG_A;
    try {
      const cronRes = await fetch(`${base}/api/cron/service-due`, {
        method: "POST",
        headers: { authorization: `Bearer ${process.env.PLATFORM_CRON_SECRET}` },
      });
      expect(cronRes.status).toBe(200);
    } finally {
      if (prevBind === undefined) delete process.env.ERA_SATELLITE_ORGANIZATION_ID;
      else process.env.ERA_SATELLITE_ORGANIZATION_ID = prevBind;
      setRuntimeConfigMemory({ deploymentTopology: "SHARED", ssoSharedSecret: SSO_SECRET });
    }
  });

  it("unconfigured topology (no deployment mode) still serves staff vehicles when session is present", async () => {
    resetRuntimeConfigMemoryForTests();
    clearProcessOrganizationBind();
    const session = await passwordLoginSession(base, ORG_NO_A, seedA.login, seedA.email, CP_A);
    const vehiclesRes = await fetch(`${base}/api/vehicles`, {
      headers: {
        cookie: `${authCookieName()}=${session}`,
        "x-era-pathname": "/api/vehicles",
        "x-era-method": "GET",
      },
    });
    expect(vehiclesRes.status).toBe(200);
    setRuntimeConfigMemory({ deploymentTopology: "SHARED", ssoSharedSecret: SSO_SECRET });
  });

  it("anonymous vehicles request is rejected", async () => {
    const res = await fetch(`${base}/api/vehicles`, {
      headers: { "x-era-pathname": "/api/vehicles", "x-era-method": "GET" },
    });
    expect(res.status).toBe(401);
  });
});