/**
 * SHARED tenancy with cleared process bind, two orgs on Postgres, Nest generated routes.
 * PIN tablet login: N/A — no separate wholesale staff PIN route.
 * Fiscal queue drain: per-org orch list + tenant-scoped backlog (kit; see docs/adr/era-fiscal-kkm-kit.md).
 */
import express from "express";
import http from "node:http";
import { createHmac, randomUUID } from "crypto";
import { SATELLITE_WHOLESALE_ORDER_CONFIRMED } from "@era/contracts";
import {
  authCookieName,
  clearLoginOrgNoCacheForTests,
  resolveVerifiedSsoFinanceRole,
  runWithSatelliteTenant,
  signSatelliteSession,
  upsertLoginOrgNo,
} from "@era/satellite-kit";
import * as SatelliteKit from "@era/satellite-kit";
import { ALL_PERMISSIONS, ROLE_CODES } from "@/lib/auth/permissions";
import { satelliteStaffRefreshCookieName } from "@era/satellite-kit/auth/satellite-staff-cookie-names";
import { clearProcessOrganizationBind } from "@era/satellite-kit/tenancy/organization-bind-runtime";
import {
  resetRuntimeConfigMemoryForTests,
  setRuntimeConfigMemory,
} from "@era/satellite-kit/tenancy/runtime-config-memory";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { prisma } from "@/lib/prisma";
import { ensureSystemRoles } from "@/lib/auth/ensure-system-wholesale-roles";
import { OWNER_ROLE_CODE } from "@/lib/auth/permission-check";
import { applyWholesaleFiscalSaleQueueCompletion } from "@/lib/fiscal-sale-queue-completion";

jest.mock("@/lib/wholesale-module-gate", () => ({
  requireWholesaleSatellite: jest.fn(async () => undefined),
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
import { SatelliteBillingBlockedError } from "@era/satellite-kit/billing/gate";
import { registerWholesaleRoutes } from "../../nest/generated/register";
import { registerKitRoutes } from "../../nest/kit-routes";

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ORG_NO_A = "104221";
const ORG_NO_B = "104222";
const CP_A = "00000000-0000-4000-8000-00000000a001";
const CP_B = "00000000-0000-4000-8000-00000000b002";
const SSO_SECRET = "test-sso-secret-16ch"; // secrets-scan:allow integration SSO fixture

function resolveIntegrationDatabaseUrl(): string | null {
  const direct = process.env.WHOLESALE_INTEGRATION_DATABASE_URL?.trim();
  if (direct) return direct;
  const base = process.env.DATABASE_URL?.trim();
  if (!base) return null;
  try {
    const url = new URL(base);
    url.pathname = "/era_wholesale_isolated_ci";
    return url.toString();
  } catch {
    return null;
  }
}

const integrationDbUrl = resolveIntegrationDatabaseUrl();
if (integrationDbUrl) {
  process.env.DATABASE_URL = integrationDbUrl;
}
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

function orderIdsFromListBody(body: unknown): string[] {
  const rows = Array.isArray(body) ? body : [];
  return rows.map((o) => (o as { id: string }).id);
}

function pickListIdsFromListBody(body: unknown): string[] {
  const rows = Array.isArray(body) ? body : [];
  return rows.map((p) => (p as { id: string }).id);
}

type Seed = {
  userId: string;
  login: string;
  email: string;
  orderId: string;
  orderNumber: string;
  buyerCounterpartyId: string;
  pickListId: string;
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

    const orderNumber = `ORD-${suffix.toUpperCase()}-${organizationId.slice(0, 8)}`;
    const buyerCounterpartyId = `buyer-cp-${suffix}-${organizationId.slice(0, 8)}`;

    await prisma.pickListLine.deleteMany({ where: { organizationId } });
    await prisma.pickList.deleteMany({ where: { organizationId } });
    await prisma.b2BOrder.deleteMany({ where: { organizationId, orderNumber } });

    const order = await prisma.b2BOrder.create({
      data: {
        organizationId,
        orderNumber,
        buyerCounterpartyId,
        amountNet: 100,
        lineCount: 2,
        channel: "B2B",
      },
    });

    const pickList = await prisma.pickList.create({
      data: {
        organizationId,
        orderId: order.id,
        lines: {
          create: [
            {
              organizationId,
              skuCode: `SKU-${suffix.toUpperCase()}`,
              qtyOrdered: 2,
            },
          ],
        },
      },
    });

    return {
      userId: user.id,
      login,
      email,
      orderId: order.id,
      orderNumber,
      buyerCounterpartyId,
      pickListId: pickList.id,
    };
  });
}

async function startOrchestratorStub(): Promise<{ base: string; close: () => void }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const pathOnly = req.url?.split("?")[0] ?? "";
      if (req.method === "POST" && pathOnly === "/api/v1/satellite-events") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
        return;
      }
      if (req.method === "POST" && pathOnly === "/internal/v1/auth/mint-staff-cp-session") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            accessToken: "cp-access-stub", // secrets-scan:allow integration orchestrator stub token
            refreshToken: "cp-refresh-stub", // secrets-scan:allow integration orchestrator stub token
          }),
        );
        return;
      }
      if (req.method === "GET" && pathOnly === "/v1/support/conversations") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end("[]");
        return;
      }
      res.writeHead(404);
      res.end();
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        reject(new Error("orchestrator stub listen failed"));
        return;
      }
      resolve({
        base: `http://127.0.0.1:${addr.port}`,
        close: () => server.close(),
      });
    });
  });
}

describePg("wholesale SHARED auth tenant (integration)", () => {
  const prevAuth = process.env.AUTH_JWT_SECRET;
  const prevSso = process.env.ERA_SSO_SHARED_SECRET;
  const prevUnlock = process.env.ERA_DEV_UNLOCK_ALL_MODULES;
  const prevBridge = process.env.SATELLITE_BRIDGE_SECRET;
  const prevEventTok = process.env.SATELLITE_EVENT_SERVICE_TOKEN;
  const prevDb = process.env.DATABASE_URL;
  const prevOrchUrl = process.env.ORCHESTRATOR_URL;
  const prevOrchEventUrl = process.env.ORCHESTRATOR_EVENT_URL;
  const prevCpUrl = process.env.CONTROL_PLANE_URL;
  let seedA: Seed;
  let seedB: Seed;
  let base = "";
  let closer: () => void;
  let orchCloser: () => void;

  beforeAll(async () => {
    const orch = await startOrchestratorStub();
    orchCloser = orch.close;
    process.env.ORCHESTRATOR_URL = orch.base;
    process.env.ORCHESTRATOR_EVENT_URL = orch.base;
    process.env.CONTROL_PLANE_URL = orch.base;

    if (integrationDbUrl) process.env.DATABASE_URL = integrationDbUrl;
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
    registerWholesaleRoutes(router as never);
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
    orchCloser?.();
    if (prevOrchUrl === undefined) delete process.env.ORCHESTRATOR_URL;
    else process.env.ORCHESTRATOR_URL = prevOrchUrl;
    if (prevOrchEventUrl === undefined) delete process.env.ORCHESTRATOR_EVENT_URL;
    else process.env.ORCHESTRATOR_EVENT_URL = prevOrchEventUrl;
    if (prevCpUrl === undefined) delete process.env.CONTROL_PLANE_URL;
    else process.env.CONTROL_PLANE_URL = prevCpUrl;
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

  it("password login binds tenant and lists only that org orders", async () => {
    const session = await passwordLoginSession(base, ORG_NO_A, seedA.login, seedA.email, CP_A);

    const ordersRes = await fetch(`${base}/api/orders`, {
      headers: {
        cookie: `${authCookieName()}=${session}`,
        "x-era-pathname": "/api/orders",
        "x-era-method": "GET",
      },
    });
    expect(ordersRes.status).toBe(200);
    const ids = orderIdsFromListBody(await ordersRes.json());
    expect(ids).toContain(seedA.orderId);
    expect(ids).not.toContain(seedB.orderId);
  });

  it("SSO exchange scopes orders to org B", async () => {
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

    const ordersRes = await fetch(`${base}/api/orders`, {
      headers: {
        cookie: `${authCookieName()}=${session}`,
        "x-era-pathname": "/api/orders",
        "x-era-method": "GET",
      },
    });
    expect(ordersRes.status).toBe(200);
    const ids = orderIdsFromListBody(await ordersRes.json());
    expect(ids).toContain(seedB.orderId);
    expect(ids).not.toContain(seedA.orderId);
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

  it("anonymous GET /api/orders returns 401", async () => {
    const ordersRes = await fetch(`${base}/api/orders`, {
      headers: { "x-era-pathname": "/api/orders", "x-era-method": "GET" },
    });
    expect(ordersRes.status).toBe(401);
  });

  it("events/dispatch requires x-era-organization-id with SATELLITE_WHOLESALE_ORDER_CONFIRMED payload", async () => {
    const bad = await fetch(`${base}/api/events/dispatch`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${process.env.SATELLITE_EVENT_SERVICE_TOKEN}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        type: SATELLITE_WHOLESALE_ORDER_CONFIRMED,
        payload: { orderId: seedA.orderId },
      }),
    });
    expect(bad.status).toBe(400);

    const ok = await fetch(`${base}/api/events/dispatch`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${process.env.SATELLITE_EVENT_SERVICE_TOKEN}`,
        "content-type": "application/json",
        "x-era-organization-id": ORG_A,
      },
      body: JSON.stringify({
        type: SATELLITE_WHOLESALE_ORDER_CONFIRMED,
        payload: {
          orderId: seedA.orderId,
          buyerCounterpartyId: seedA.buyerCounterpartyId,
          amountNet: 100,
          currency: "AZN",
          lineCount: 2,
          channel: "B2B",
        },
      }),
    });
    expect(ok.status).toBe(200);
    const okBody = (await ok.json()) as { ok?: boolean };
    expect(okBody.ok).toBe(true);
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

  it("parallel sessions cannot read the other org order list", async () => {
    const sessionA = await ownerAccessCookie(ORG_A, seedA, CP_A);
    const sessionB = await ownerAccessCookie(ORG_B, seedB, CP_B);
    const resA = await fetch(`${base}/api/orders`, {
      headers: {
        cookie: `${authCookieName()}=${sessionA}`,
        "x-era-pathname": "/api/orders",
        "x-era-method": "GET",
      },
    });
    const resB = await fetch(`${base}/api/orders`, {
      headers: {
        cookie: `${authCookieName()}=${sessionB}`,
        "x-era-pathname": "/api/orders",
        "x-era-method": "GET",
      },
    });
    const idsA = orderIdsFromListBody(await resA.json());
    const idsB = orderIdsFromListBody(await resB.json());
    expect(idsA).toContain(seedA.orderId);
    expect(idsA).not.toContain(seedB.orderId);
    expect(idsB).toContain(seedB.orderId);
    expect(idsB).not.toContain(seedA.orderId);
  });

  it("pick-lists GET isolates org data", async () => {
    const sessionA = await ownerAccessCookie(ORG_A, seedA, CP_A);
    const sessionB = await ownerAccessCookie(ORG_B, seedB, CP_B);
    const resA = await fetch(`${base}/api/pick-lists`, {
      headers: {
        cookie: `${authCookieName()}=${sessionA}`,
        "x-era-pathname": "/api/pick-lists",
        "x-era-method": "GET",
      },
    });
    const resB = await fetch(`${base}/api/pick-lists`, {
      headers: {
        cookie: `${authCookieName()}=${sessionB}`,
        "x-era-pathname": "/api/pick-lists",
        "x-era-method": "GET",
      },
    });
    expect(resA.status).toBe(200);
    expect(resB.status).toBe(200);
    const idsA = pickListIdsFromListBody(await resA.json());
    const idsB = pickListIdsFromListBody(await resB.json());
    expect(idsA).toContain(seedA.pickListId);
    expect(idsA).not.toContain(seedB.pickListId);
    expect(idsB).toContain(seedB.pickListId);
    expect(idsB).not.toContain(seedA.pickListId);
  });

  it("DEDICATED with ERA_SATELLITE_ORGANIZATION_ID lists orders for bound org only", async () => {
    setRuntimeConfigMemory({ deploymentTopology: "DEDICATED", ssoSharedSecret: SSO_SECRET });
    const prevBind = process.env.ERA_SATELLITE_ORGANIZATION_ID;
    process.env.ERA_SATELLITE_ORGANIZATION_ID = ORG_A;
    try {
      const session = await passwordLoginSession(base, ORG_NO_A, seedA.login, seedA.email, CP_A);
      const ordersRes = await fetch(`${base}/api/orders`, {
        headers: {
          cookie: `${authCookieName()}=${session}`,
          "x-era-pathname": "/api/orders",
          "x-era-method": "GET",
        },
      });
      expect(ordersRes.status).toBe(200);
      const ids = orderIdsFromListBody(await ordersRes.json());
      expect(ids).toContain(seedA.orderId);
    } finally {
      if (prevBind === undefined) delete process.env.ERA_SATELLITE_ORGANIZATION_ID;
      else process.env.ERA_SATELLITE_ORGANIZATION_ID = prevBind;
      setRuntimeConfigMemory({ deploymentTopology: "SHARED", ssoSharedSecret: SSO_SECRET });
    }
  });

  it("unconfigured topology health 200 and anonymous orders 401", async () => {
    resetRuntimeConfigMemoryForTests();
    clearProcessOrganizationBind();
    const prevBind = process.env.ERA_SATELLITE_ORGANIZATION_ID;
    delete process.env.ERA_SATELLITE_ORGANIZATION_ID;
    try {
      const health = await fetch(`${base}/api/health`);
      expect(health.status).toBe(200);
      const ordersRes = await fetch(`${base}/api/orders`, {
        headers: { "x-era-pathname": "/api/orders", "x-era-method": "GET" },
      });
      expect(ordersRes.status).toBe(401);
    } finally {
      if (prevBind !== undefined) process.env.ERA_SATELLITE_ORGANIZATION_ID = prevBind;
      setRuntimeConfigMemory({ deploymentTopology: "SHARED", ssoSharedSecret: SSO_SECRET });
    }
  });

  it("GET /api/support/v1/support/conversations with staff cookie proxies in tenant context", async () => {
    const session = await ownerAccessCookie(ORG_A, seedA, CP_A);
    const res = await fetch(`${base}/api/support/v1/support/conversations`, {
      headers: { cookie: `${authCookieName()}=${session}` },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([]);
  });

  it("database error during session user load returns 500 without tenant bypass retry", async () => {
    const session = await ownerAccessCookie(ORG_A, seedA, CP_A);
    const findFirstSpy = jest
      .spyOn(prisma.user, "findFirst")
      .mockRejectedValueOnce(new Error("integration simulated database read failure"));
    const findManySpy = jest.spyOn(prisma.b2BOrder, "findMany");
    try {
      const res = await fetch(`${base}/api/orders`, {
        headers: {
          cookie: `${authCookieName()}=${session}`,
          "x-era-pathname": "/api/orders",
          "x-era-method": "GET",
        },
      });
      expect(res.status).toBe(500);
      expect(findManySpy).not.toHaveBeenCalled();
    } finally {
      findFirstSpy.mockRestore();
      findManySpy.mockRestore();
    }
  });

  it("billing gate 402 does not retry list handler without tenant", async () => {
    const session = await ownerAccessCookie(ORG_A, seedA, CP_A);
    const billingGate = jest.fn().mockRejectedValue(
      new SatelliteBillingBlockedError({
        code: "BILLING_HARD_BLOCK",
        message: "Billing blocked",
        status: 402,
        billingStatus: "HARD_BLOCK",
      }),
    );
    const actualReadStaffSession = jest
      .requireActual<typeof SatelliteKit>("@era/satellite-kit")
      .readSatelliteStaffSession.bind(SatelliteKit);
    const readSpy = jest.spyOn(SatelliteKit, "readSatelliteStaffSession").mockImplementation((input) =>
      actualReadStaffSession({
        ...input,
        billingGate,
      }),
    );
    const findManySpy = jest.spyOn(prisma.b2BOrder, "findMany");
    try {
      const res = await fetch(`${base}/api/orders`, {
        headers: {
          cookie: `${authCookieName()}=${session}`,
          "x-era-pathname": "/api/orders",
          "x-era-method": "GET",
        },
      });
      expect(res.status).toBe(402);
      expect(findManySpy).not.toHaveBeenCalled();
    } finally {
      readSpy.mockRestore();
      findManySpy.mockRestore();
    }
  });

  it("GET /api/orders with session empty permissions and non-owner fails closed without tenant bypass retry", async () => {
    const restrictedLogin = "picker-restricted-a";
    const subId = randomUUID();
    await runWithSatelliteTenant({ organizationId: ORG_A }, async () => {
      const pickerRole = await prisma.role.findFirst({
        where: { organizationId: ORG_A, code: ROLE_CODES.WAREHOUSE_PICKER },
      });
      if (!pickerRole) throw new Error("picker role missing");
      await prisma.role.update({
        where: { id: pickerRole.id },
        data: { permissionsJson: "[]", permissionCatalogVersion: 2 },
      });
      await prisma.user.upsert({
        where: { organizationId_login: { organizationId: ORG_A, login: restrictedLogin } },
        create: {
          organizationId: ORG_A,
          login: restrictedLogin,
          email: "picker-restricted-a@example.com",
          fullName: "Picker restricted",
          passwordHash: "unused",
          roleId: pickerRole.id,
          status: "ACTIVE",
          controlPlaneUserId: subId,
          sessionVersion: 0,
        },
        update: { roleId: pickerRole.id, status: "ACTIVE", controlPlaneUserId: subId },
      });
    });

    const session = await signSatelliteSession({
      sub: subId,
      login: restrictedLogin,
      role: ROLE_CODES.WAREHOUSE_PICKER,
      fullName: "Picker restricted",
      organizationId: ORG_A,
      isOwner: false,
      permissions: [],
      sessionVersion: 0,
    });

    const findManySpy = jest.spyOn(prisma.b2BOrder, "findMany");
    const res = await fetch(`${base}/api/orders`, {
      headers: {
        cookie: `${authCookieName()}=${session}`,
        "x-era-pathname": "/api/orders",
        "x-era-method": "GET",
      },
    });
    expect(res.status).toBe(403);
    expect(findManySpy.mock.calls.length).toBeLessThanOrEqual(1);
    findManySpy.mockRestore();
  });

  it("applyWholesaleFiscalSaleQueueCompletion under org A tenant updates only org A order fiscalNumber", async () => {
    const receiptId = `FISC-${randomUUID().slice(0, 8)}`;
    await runWithSatelliteTenant({ organizationId: ORG_A }, async () => {
      await applyWholesaleFiscalSaleQueueCompletion({
        documentRef: seedA.orderId,
        saleInput: {
          organizationId: ORG_A,
          documentRef: seedA.orderId,
          fiscalDeviceId: "DEV-INT",
          lines: [{ name: "Item", qty: 1, unitPrice: 1, vatRate: 0 }],
          tenders: [{ method: "CASH", amount: 1 }],
        },
        result: {
          receiptId,
          qrPayload: null,
          driver: "STUB",
          fiscalDeviceId: "DEV-INT",
          fiscalMetadata: {
            longId: receiptId,
            shortId: "1",
            documentNumber: "1",
            intRef: seedA.orderId,
          },
        },
      });
    });

    const [orderA, orderB] = await Promise.all([
      runWithSatelliteTenant({ organizationId: ORG_A }, async () =>
        prisma.b2BOrder.findUnique({ where: { id: seedA.orderId } }),
      ),
      runWithSatelliteTenant({ organizationId: ORG_B }, async () =>
        prisma.b2BOrder.findUnique({ where: { id: seedB.orderId } }),
      ),
    ]);
    expect(orderA?.fiscalNumber).toBe(receiptId);
    expect(orderB?.fiscalNumber).toBeNull();
  });
});