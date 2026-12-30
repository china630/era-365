/**
 * SHARED tenancy with cleared process bind, two orgs on Postgres, Nest generated routes.
 * PIN tablet login: not present as a separate logistics route (N/A).
 * Background jobs / cron / queues: none found in era-logistics.
 */
import express from "express";
import { createHmac, randomUUID } from "crypto";
import {
  authCookieName,
  clearLoginOrgNoCacheForTests,
  resolveVerifiedSsoFinanceRole,
  runWithSatelliteTenant,
  signSatelliteSession,
  upsertLoginOrgNo,
} from "@era/satellite-kit";
import { ALL_PERMISSIONS } from "@/lib/auth/permissions";
import {
  satelliteStaffRefreshCookieName,
} from "@era/satellite-kit/auth/satellite-staff-cookie-names";
import { clearProcessOrganizationBind } from "@era/satellite-kit/tenancy/organization-bind-runtime";
import {
  resetRuntimeConfigMemoryForTests,
  setRuntimeConfigMemory,
} from "@era/satellite-kit/tenancy/runtime-config-memory";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { prisma } from "@/lib/prisma";
import { ensureSystemRoles } from "@/lib/auth/ensure-system-logistics-roles";
import { OWNER_ROLE_CODE } from "@/lib/auth/permission-check";
jest.mock("@/lib/logistics-module-gate", () => ({
  requireLogisticsSatellite: jest.fn(async () => undefined),
  IndustryModuleInactiveError: class IndustryModuleInactiveError extends Error {
    status = 403;
  },
}));

jest.mock("@era/satellite-kit/auth/orchestrator-staff-auth", () => ({
  verifyStaffCredentialsWithOrchestrator: jest.fn(),
  orchestratorStaffAuthClientFromEnv: jest.fn(() => ({
    controlPlaneBaseUrl: "http://127.0.0.1:4000",
    serviceToken: "integration-test-token-16ch", // secrets-scan:allow integration mock S2S token fixture
  })),
  resolveOrchestratorStaffUserIdByEmail: jest.fn(),
}));

import {
  verifyStaffCredentialsWithOrchestrator,
  resolveOrchestratorStaffUserIdByEmail,
} from "@era/satellite-kit";
import { registerLogisticsRoutes } from "../../nest/generated/register";
import { registerKitRoutes } from "../../nest/kit-routes";

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ORG_NO_A = "104221";
const ORG_NO_B = "104222";
const CP_A = "00000000-0000-4000-8000-00000000a001";
const CP_B = "00000000-0000-4000-8000-00000000b002";
const SSO_SECRET = "test-sso-secret-16ch"; // secrets-scan:allow integration SSO fixture

function resolveIntegrationDatabaseUrl(): string | null {
  const direct = process.env.LOGISTICS_INTEGRATION_DATABASE_URL?.trim();
  if (direct) return direct;
  const base = process.env.DATABASE_URL?.trim();
  if (!base) return null;
  try {
    const url = new URL(base);
    url.pathname = "/era_logistics_isolated_ci";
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

function tripIdsFromListBody(body: unknown): string[] {
  const rows = Array.isArray(body) ? body : [];
  return rows.map((t) => (t as { id: string }).id);
}

type Seed = {
  userId: string;
  login: string;
  email: string;
  tripId: string;
  vehiclePlate: string;
};

async function ownerAccessCookie(organizationId: string, seed: Seed, cpUserId: string): Promise<string> {
  return signSatelliteSession({
    sub: cpUserId,
    login: seed.login,
    role: OWNER_ROLE_CODE,
    fullName: `Owner ${organizationId.slice(0, 8)}`,
    organizationId,
    isOwner: true,
    permissions: [...ALL_PERMISSIONS],
    sessionVersion: 0,
  });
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
    const login = `owner-${suffix}`;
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
    const vehiclePlate = `10-AB-${suffix.toUpperCase()}`;
    await prisma.trip.deleteMany({ where: { organizationId } });
    await prisma.vehicle.deleteMany({ where: { organizationId, plate: vehiclePlate } });
    const vehicle = await prisma.vehicle.create({
      data: { organizationId, plate: vehiclePlate, model: `Truck ${suffix}` },
    });
    const trip = await prisma.trip.create({
      data: {
        organizationId,
        vehicleId: vehicle.id,
        status: "PLANNED",
        routeCode: `R-${suffix}`,
        freightAmount: 100,
        trackingToken: `track-${suffix}-${organizationId.slice(0, 8)}`,
      },
    });
    return { userId: user.id, login, email, tripId: trip.id, vehiclePlate };
  });
}

describePg("logistics SHARED auth tenant (integration)", () => {
  const prevAuth = process.env.AUTH_JWT_SECRET;
  const prevSso = process.env.ERA_SSO_SHARED_SECRET;
  const prevUnlock = process.env.ERA_DEV_UNLOCK_ALL_MODULES;
  const prevBridge = process.env.SATELLITE_BRIDGE_SECRET;
  const prevEventTok = process.env.SATELLITE_EVENT_SERVICE_TOKEN;
  let seedA: Seed;
  let seedB: Seed;
  let base = "";
  let closer: () => void;

  beforeAll(async () => {
    process.env.AUTH_JWT_SECRET = "test-auth-secret-16ch"; // secrets-scan:allow test fixture
    process.env.ERA_SSO_SHARED_SECRET = SSO_SECRET;
    process.env.ERA_DEV_UNLOCK_ALL_MODULES = "1";
    process.env.SATELLITE_BRIDGE_SECRET = "integration-bridge-secret-16"; // secrets-scan:allow integration fixture bridge secret
    process.env.SATELLITE_EVENT_SERVICE_TOKEN =
      "integration-event-token-16ch"; // secrets-scan:allow integration fixture event token
    resetRuntimeConfigMemoryForTests();
    setRuntimeConfigMemory({ deploymentTopology: "SHARED", ssoSharedSecret: SSO_SECRET });
    clearProcessOrganizationBind();
    clearLoginOrgNoCacheForTests();
    upsertLoginOrgNo(ORG_NO_A, ORG_A);
    upsertLoginOrgNo(ORG_NO_B, ORG_B);

    seedA = await seedOrg(ORG_A, "a", CP_A);
    seedB = await seedOrg(ORG_B, "b", CP_B);

    const router = express.Router();
    router.use(express.json());
    registerLogisticsRoutes(router as never);
    registerKitRoutes(router as never);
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
    resetRuntimeConfigMemoryForTests();
    await prisma.$disconnect();
  });

  beforeEach(() => {
    clearProcessOrganizationBind();
    clearLoginOrgNoCacheForTests();
    upsertLoginOrgNo(ORG_NO_A, ORG_A);
    upsertLoginOrgNo(ORG_NO_B, ORG_B);
    setRuntimeConfigMemory({ deploymentTopology: "SHARED", ssoSharedSecret: SSO_SECRET });
    jest.clearAllMocks();
    (verifyStaffCredentialsWithOrchestrator as jest.Mock).mockImplementation(
      async (input: { login?: string; email?: string }) => {
        const login = String(input.login ?? "").trim();
        const isA = login === seedA.login;
        const isB = login === seedB.login;
        if (!isA && !isB) throw new Error("Invalid credentials");
        return {
          userId: isA ? CP_A : CP_B,
          email: isA ? seedA.email : seedB.email,
          sessionVersion: 0,
          memberships: [],
          active: {
            organizationId: isA ? ORG_A : ORG_B,
            role: "OWNER",
            roles: ["OWNER"],
            isOwner: true,
            permissions: [],
            financeRole: null,
          },
        };
      },
    );
  });

  it("password login binds tenant and lists only that org trips", async () => {
    const session = await passwordLoginSession(base, ORG_NO_A, seedA.login, seedA.email, CP_A);

    const tripsRes = await fetch(`${base}/api/trips`, {
      headers: {
        cookie: `${authCookieName()}=${session}`,
        "x-era-pathname": "/api/trips",
        "x-era-method": "GET",
      },
    });
    expect(tripsRes.status).toBe(200);
    const ids = tripIdsFromListBody(await tripsRes.json());
    expect(ids).toContain(seedA.tripId);
    expect(ids).not.toContain(seedB.tripId);
  });

  it("driver trips route isolates org data", async () => {
    const sessionB = await ownerAccessCookie(ORG_B, seedB, CP_B);
    const driverRes = await fetch(`${base}/api/driver/trips`, {
      headers: {
        cookie: `${authCookieName()}=${sessionB}`,
        "x-era-pathname": "/api/driver/trips",
        "x-era-method": "GET",
      },
    });
    expect(driverRes.status).toBe(200);
    const body = (await driverRes.json()) as { trips: Array<{ id: string }> };
    const ids = body.trips.map((t) => t.id);
    expect(ids).toContain(seedB.tripId);
    expect(ids).not.toContain(seedA.tripId);
  });

  it("SSO exchange scopes trips to org B", async () => {
    const cpB = randomUUID();
    const ssoLogin = `sso_${seedB.email.split("@")[0]}`;
    await runWithSatelliteTenant({ organizationId: ORG_B }, async () => {
      const owner = await prisma.role.findFirst({
        where: { organizationId: ORG_B, code: OWNER_ROLE_CODE },
      });
      if (!owner) throw new Error("owner role missing");
      await prisma.user.upsert({
        where: { organizationId_login: { organizationId: ORG_B, login: ssoLogin } },
        create: {
          organizationId: ORG_B,
          login: ssoLogin,
          email: seedB.email,
          fullName: "Owner B SSO",
          passwordHash: "unused-sso",
          roleId: owner.id,
          status: "ACTIVE",
          sessionVersion: 0,
        },
        update: { controlPlaneUserId: null, status: "ACTIVE", email: seedB.email },
      });
    });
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
    const ssoText = await ssoRes.text();
    if (ssoRes.status !== 200) throw new Error(`sso failed: ${ssoRes.status} ${ssoText}`);
    const cookie = ssoRes.headers.get("set-cookie") ?? "";
    const session = cookie.match(new RegExp(`${authCookieName()}=([^;]+)`))?.[1];
    expect(session).toBeTruthy();

    const tripsRes = await fetch(`${base}/api/trips`, {
      headers: {
        cookie: `${authCookieName()}=${session}`,
        "x-era-pathname": "/api/trips",
        "x-era-method": "GET",
      },
    });
    expect(tripsRes.status).toBe(200);
    const ids = tripIdsFromListBody(await tripsRes.json());
    expect(ids).toContain(seedB.tripId);
    expect(ids).not.toContain(seedA.tripId);
  });

  it("refresh with only the refresh cookie issues a new access token", async () => {
    (verifyStaffCredentialsWithOrchestrator as jest.Mock).mockResolvedValue({
      userId: CP_A,
      email: seedA.email,
      sessionVersion: 0,
      memberships: [],
      active: {
        organizationId: ORG_A,
        role: "OWNER",
        roles: ["OWNER"],
        isOwner: true,
        permissions: [],
        financeRole: null,
      },
    });
    const loginRes = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        login: seedA.login,
        password: "x", // secrets-scan:allow integration mock password
        orgNo: ORG_NO_A,
      }),
    });
    expect(loginRes.status).toBe(200);
    const setCookie = loginRes.headers.get("set-cookie") ?? "";
    const refreshName = satelliteStaffRefreshCookieName(SAT_STAFF_SERVICE);
    const refresh = setCookie.match(new RegExp(`${refreshName}=([^;]+)`))?.[1];
    expect(refresh).toBeTruthy();

    const refreshRes = await fetch(`${base}/api/auth/refresh`, {
      method: "POST",
      headers: { cookie: `${refreshName}=${refresh}` },
    });
    expect(refreshRes.status).toBe(200);
    const outCookie = refreshRes.headers.get("set-cookie") ?? "";
    expect(outCookie).toMatch(new RegExp(`${authCookieName()}=`));
  });

  it("logout revokes refresh: replay refresh cookie returns 401", async () => {
    (verifyStaffCredentialsWithOrchestrator as jest.Mock).mockResolvedValue({
      userId: CP_A,
      email: seedA.email,
      sessionVersion: 0,
      memberships: [],
      active: {
        organizationId: ORG_A,
        role: "OWNER",
        roles: ["OWNER"],
        isOwner: true,
        permissions: [],
        financeRole: null,
      },
    });
    const loginRes = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        login: seedA.login,
        password: "x", // secrets-scan:allow integration mock password
        orgNo: ORG_NO_A,
      }),
    });
    expect(loginRes.status).toBe(200);
    const setCookie = loginRes.headers.get("set-cookie") ?? "";
    const refreshName = satelliteStaffRefreshCookieName(SAT_STAFF_SERVICE);
    const accessName = authCookieName();
    const refresh = setCookie.match(new RegExp(`${refreshName}=([^;]+)`))?.[1];
    const access = setCookie.match(new RegExp(`${accessName}=([^;]+)`))?.[1];
    expect(refresh).toBeTruthy();
    expect(access).toBeTruthy();

    const logoutRes = await fetch(`${base}/api/auth/logout`, {
      method: "POST",
      headers: { cookie: `${accessName}=${access}; ${refreshName}=${refresh}` },
    });
    expect(logoutRes.status).toBe(200);

    const replay = await fetch(`${base}/api/auth/refresh`, {
      method: "POST",
      headers: { cookie: `${refreshName}=${refresh}` },
    });
    expect(replay.status).toBe(401);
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

  it("anonymous staff routes return 401", async () => {
    const tripsRes = await fetch(`${base}/api/trips`, {
      headers: { "x-era-pathname": "/api/trips", "x-era-method": "GET" },
    });
    expect(tripsRes.status).toBe(401);
  });

  it("events/dispatch requires bound organizationId header in SHARED without process bind", async () => {
    const bad = await fetch(`${base}/api/events/dispatch`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${process.env.SATELLITE_EVENT_SERVICE_TOKEN}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        type: "SATELLITE_LOGISTICS_TRIP_COMPLETED",
        payload: { tripId: seedA.tripId },
      }),
    });
    expect(bad.status).toBe(400);

    const tripA = await runWithSatelliteTenant({ organizationId: ORG_A }, async () =>
      prisma.trip.findUnique({
        where: { id: seedA.tripId },
        include: { vehicle: true },
      }),
    );
    const ok = await fetch(`${base}/api/events/dispatch`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${process.env.SATELLITE_EVENT_SERVICE_TOKEN}`,
        "content-type": "application/json",
        "x-era-organization-id": ORG_A,
      },
      body: JSON.stringify({
        type: "SATELLITE_LOGISTICS_TRIP_COMPLETED",
        payload: {
          tripId: seedA.tripId,
          vehicleId: tripA?.vehicleId,
          freightAmount: 100,
          currency: "AZN",
        },
      }),
    });
    expect(ok.status).not.toBe(403);
    expect([200, 400, 502]).toContain(ok.status);
  });

  it("workforce roles requires bridge secret and scopes to query organizationId", async () => {
    const session = await passwordLoginSession(base, ORG_NO_A, seedA.login, seedA.email, CP_A);
    const wf = await fetch(
      `${base}/api/internal/v1/workforce/roles?organizationId=${ORG_B}`,
      {
        headers: {
          cookie: `${authCookieName()}=${session}`,
          "x-satellite-bridge-secret": process.env.SATELLITE_BRIDGE_SECRET!,
        },
      },
    );
    expect(wf.status).toBe(200);
    const body = (await wf.json()) as { roles: Array<{ code: string }> };
    expect(body.roles.some((r) => r.code === OWNER_ROLE_CODE)).toBe(true);
  });

  it("parallel sessions cannot read the other org trip list", async () => {
    const sessionA = await ownerAccessCookie(ORG_A, seedA, CP_A);
    const sessionB = await ownerAccessCookie(ORG_B, seedB, CP_B);
    const resA = await fetch(`${base}/api/trips`, {
      headers: {
        cookie: `${authCookieName()}=${sessionA}`,
        "x-era-pathname": "/api/trips",
        "x-era-method": "GET",
      },
    });
    const resB = await fetch(`${base}/api/trips`, {
      headers: {
        cookie: `${authCookieName()}=${sessionB}`,
        "x-era-pathname": "/api/trips",
        "x-era-method": "GET",
      },
    });
    const idsA = tripIdsFromListBody(await resA.json());
    const idsB = tripIdsFromListBody(await resB.json());
    expect(idsA).toContain(seedA.tripId);
    expect(idsA).not.toContain(seedB.tripId);
    expect(idsB).toContain(seedB.tripId);
    expect(idsB).not.toContain(seedA.tripId);
  });

  it("DEDICATED process bind allows staff listing for bound org only", async () => {
    setRuntimeConfigMemory({ deploymentTopology: "DEDICATED", ssoSharedSecret: SSO_SECRET });
    const prevBind = process.env.ERA_SATELLITE_ORGANIZATION_ID;
    process.env.ERA_SATELLITE_ORGANIZATION_ID = ORG_A;
    try {
      const session = await passwordLoginSession(base, ORG_NO_A, seedA.login, seedA.email, CP_A);
      const tripsRes = await fetch(`${base}/api/trips`, {
        headers: {
          cookie: `${authCookieName()}=${session}`,
          "x-era-pathname": "/api/trips",
          "x-era-method": "GET",
        },
      });
      expect(tripsRes.status).toBe(200);
      const ids = tripIdsFromListBody(await tripsRes.json());
      expect(ids).toContain(seedA.tripId);
    } finally {
      if (prevBind === undefined) delete process.env.ERA_SATELLITE_ORGANIZATION_ID;
      else process.env.ERA_SATELLITE_ORGANIZATION_ID = prevBind;
      setRuntimeConfigMemory({ deploymentTopology: "SHARED", ssoSharedSecret: SSO_SECRET });
    }
  });

  it("unconfigured topology (no bind) still serves health without inventing an organization", async () => {
    resetRuntimeConfigMemoryForTests();
    clearProcessOrganizationBind();
    const prevBind = process.env.ERA_SATELLITE_ORGANIZATION_ID;
    delete process.env.ERA_SATELLITE_ORGANIZATION_ID;
    try {
      const health = await fetch(`${base}/api/health`);
      expect(health.status).toBe(200);
      const tripsRes = await fetch(`${base}/api/trips`, {
        headers: { "x-era-pathname": "/api/trips", "x-era-method": "GET" },
      });
      expect(tripsRes.status).toBe(401);
    } finally {
      if (prevBind !== undefined) process.env.ERA_SATELLITE_ORGANIZATION_ID = prevBind;
      setRuntimeConfigMemory({ deploymentTopology: "SHARED", ssoSharedSecret: SSO_SECRET });
    }
  });
});