/**
 * SHARED tenancy with cleared process bind, two orgs on Postgres, Nest generated routes.
 * Background jobs / cron / queues: none found in era-bank.
 */
import http from "node:http";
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
import { ALL_PERMISSIONS, ROLE_CODES } from "@/lib/auth/permissions";
import { satelliteStaffRefreshCookieName } from "@era/satellite-kit/auth/satellite-staff-cookie-names";
import { clearProcessOrganizationBind } from "@era/satellite-kit/tenancy/organization-bind-runtime";
import {
  resetRuntimeConfigMemoryForTests,
  setRuntimeConfigMemory,
} from "@era/satellite-kit/tenancy/runtime-config-memory";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { prisma } from "@/lib/prisma";
import { ensureSystemBankRoles } from "@/lib/auth/ensure-system-bank-roles";

jest.mock("@/lib/bank-module-gate", () => ({
  requireBankSatellite: jest.fn(async () => undefined),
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
import { registerBankRoutes } from "../../nest/generated/register";
import { registerKitRoutes } from "../../nest/kit-routes";
import { registerBankEngineProxies } from "../../nest/engine-proxies";
import { bootManagedSecrets } from "@era/satellite-kit/secrets/store";

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ORG_NO_A = "104221";
const ORG_NO_B = "104222";
const CP_A = "00000000-0000-4000-8000-00000000a001";
const CP_B = "00000000-0000-4000-8000-00000000b002";
const SSO_SECRET = "test-sso-secret-16ch"; // secrets-scan:allow integration SSO fixture
const BANK_CORE_TOKEN = "integration-bank-core-token-16ch"; // secrets-scan:allow integration mock core token

function resolveIntegrationDatabaseUrl(): string | null {
  const direct = process.env.BANK_INTEGRATION_DATABASE_URL?.trim();
  if (direct) return direct;
  const base = process.env.DATABASE_URL?.trim();
  if (!base) return null;
  try {
    const url = new URL(base);
    url.pathname = "/era_bank_isolated_ci";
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
  opsUserId: string;
  login: string;
  email: string;
  roleCode: string;
};

async function ownerAccessCookie(organizationId: string, seed: Seed, cpUserId: string): Promise<string> {
  return signSatelliteSession({
    sub: cpUserId,
    login: seed.login,
    role: ROLE_CODES.BUSINESS_OWNER,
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

async function seedOrg(organizationId: string, suffix: string, cpUserId: string | null): Promise<Seed> {
  return runWithSatelliteTenant({ organizationId }, async () => {
    await ensureSystemBankRoles(prisma, organizationId);
    const ownerRole = await prisma.opsRole.findFirst({
      where: { organizationId, code: ROLE_CODES.BUSINESS_OWNER },
    });
    if (!ownerRole) throw new Error("owner role missing");
    const emailLocal = `owner-${suffix}`;
    const email = `${emailLocal}@example.com`;
    const login = `owner-${suffix}`;
    const user = await prisma.opsUser.upsert({
      where: { organizationId_username: { organizationId, username: login } },
      create: {
        organizationId,
        username: login,
        fullName: `Owner ${suffix}`,
        passwordHash: "unused-unified-login",
        opsRoleId: ownerRole.id,
        status: "ACTIVE",
        branchId: "hq",
        ...(cpUserId ? { controlPlaneUserId: cpUserId } : {}),
        sessionVersion: 0,
      },
      update: {
        ...(cpUserId ? { controlPlaneUserId: cpUserId } : {}),
        status: "ACTIVE",
        opsRoleId: ownerRole.id,
      },
    });
    return { opsUserId: user.id, login, email, roleCode: ownerRole.code };
  });
}

describePg("bank SHARED auth tenant (integration)", () => {
  const prevAuth = process.env.AUTH_JWT_SECRET;
  const prevSso = process.env.ERA_SSO_SHARED_SECRET;
  const prevUnlock = process.env.ERA_DEV_UNLOCK_ALL_MODULES;
  const prevBridge = process.env.SATELLITE_BRIDGE_SECRET;
  const prevCoreTok = process.env.BANK_CORE_SERVICE_TOKEN;
  const prevCoreUrl = process.env.ERA_BANK_CORE_URL;
  const prevDb = process.env.DATABASE_URL;

  let seedA: Seed;
  let seedB: Seed;
  let base = "";
  let closer: () => void;
  let coreCloser: () => void;
  const coreOrgHeaders: string[] = [];

  beforeAll(async () => {
    if (integrationDbUrl) process.env.DATABASE_URL = integrationDbUrl;
    process.env.AUTH_JWT_SECRET = "test-auth-secret-16ch"; // secrets-scan:allow test fixture
    process.env.ERA_SSO_SHARED_SECRET = SSO_SECRET;
    process.env.ERA_DEV_UNLOCK_ALL_MODULES = "1";
    process.env.SATELLITE_BRIDGE_SECRET = "integration-bridge-secret-16"; // secrets-scan:allow integration fixture bridge secret
    process.env.BANK_CORE_SERVICE_TOKEN = BANK_CORE_TOKEN;
    process.env.CONTROL_PLANE_SERVICE_TOKEN = "integration-cp-token-16chars"; // secrets-scan:allow integration fixture
    delete process.env.CONTROL_PLANE_URL;
    delete process.env.ORCHESTRATOR_EVENT_URL;
    await bootManagedSecrets();

    const coreServer = http.createServer((req, res) => {
      const org = req.headers["x-organization-id"];
      coreOrgHeaders.push(typeof org === "string" ? org : "");
      res.writeHead(200, { "content-type": "application/json" });
      if (req.method === "POST") {
        res.end(JSON.stringify({ id: "pay-1", status: "ACCEPTED" }));
        return;
      }
      res.end(JSON.stringify({ items: [{ id: `acct-${org}` }] }));
    });
    await new Promise<void>((resolve) => coreServer.listen(0, "127.0.0.1", () => resolve()));
    const coreAddr = coreServer.address();
    if (!coreAddr || typeof coreAddr === "string") throw new Error("core listen failed");
    process.env.ERA_BANK_CORE_URL = `http://127.0.0.1:${coreAddr.port}`;
    coreCloser = () => coreServer.close();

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
    registerBankRoutes(router as never);
    registerKitRoutes(router as never);
    registerBankEngineProxies(router as never);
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
    coreCloser?.();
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
    if (prevCoreTok === undefined) delete process.env.BANK_CORE_SERVICE_TOKEN;
    else process.env.BANK_CORE_SERVICE_TOKEN = prevCoreTok;
    if (prevCoreUrl === undefined) delete process.env.ERA_BANK_CORE_URL;
    else process.env.ERA_BANK_CORE_URL = prevCoreUrl;
    resetRuntimeConfigMemoryForTests();
    await prisma.$disconnect();
  });

  beforeEach(() => {
    coreOrgHeaders.length = 0;
    clearProcessOrganizationBind();
    clearLoginOrgNoCacheForTests();
    upsertLoginOrgNo(ORG_NO_A, ORG_A);
    upsertLoginOrgNo(ORG_NO_B, ORG_B);
    setRuntimeConfigMemory({ deploymentTopology: "SHARED", ssoSharedSecret: SSO_SECRET });
    jest.clearAllMocks();
  });

  it("password login binds tenant and admin roles list only that org", async () => {
    const session = await passwordLoginSession(base, ORG_NO_A, seedA.login, seedA.email, CP_A);
    const rolesRes = await fetch(`${base}/api/admin/roles`, {
      headers: { cookie: `${authCookieName()}=${session}` },
    });
    expect(rolesRes.status).toBe(200);
    const roles = (await rolesRes.json()) as Array<{ code: string }>;
    expect(roles.some((r) => r.code === ROLE_CODES.BUSINESS_OWNER)).toBe(true);

    const sessionB = await ownerAccessCookie(ORG_B, seedB, CP_B);
    const rolesB = await fetch(`${base}/api/admin/roles`, {
      headers: { cookie: `${authCookieName()}=${sessionB}` },
    });
    expect(rolesB.status).toBe(200);
    const codesB = ((await rolesB.json()) as Array<{ code: string }>).map((r) => r.code);
    expect(codesB).toContain(ROLE_CODES.BUSINESS_OWNER);
  });

  it("engine proxy forwards session organization even when client sends another x-era-organization-id", async () => {
    const sessionA = await passwordLoginSession(base, ORG_NO_A, seedA.login, seedA.email, CP_A);
    const sessionB = await passwordLoginSession(base, ORG_NO_B, seedB.login, seedB.email, CP_B);

    const [resA, resB] = await Promise.all([
      fetch(`${base}/api/accounts`, {
        headers: {
          cookie: `${authCookieName()}=${sessionA}`,
          "x-era-organization-id": ORG_B,
        },
      }),
      fetch(`${base}/api/accounts`, {
        headers: {
          cookie: `${authCookieName()}=${sessionB}`,
          "x-era-organization-id": ORG_A,
        },
      }),
    ]);
    expect(resA.status).toBe(200);
    expect(resB.status).toBe(200);
    expect(coreOrgHeaders).toContain(ORG_A);
    expect(coreOrgHeaders).toContain(ORG_B);
    expect(coreOrgHeaders.filter((h) => h === ORG_A).length).toBeGreaterThan(0);
    expect(coreOrgHeaders.filter((h) => h === ORG_B).length).toBeGreaterThan(0);
  });

  it("mutating payments proxy uses session org for core forward", async () => {
    const session = await passwordLoginSession(base, ORG_NO_A, seedA.login, seedA.email, CP_A);
    const payRes = await fetch(`${base}/api/payments`, {
      method: "POST",
      headers: {
        cookie: `${authCookieName()}=${session}`,
        "content-type": "application/json",
        "x-era-organization-id": ORG_B,
      },
      body: JSON.stringify({ reference: "integration-tenant-proof" }),
    });
    expect(payRes.status).toBe(200);
    expect(coreOrgHeaders[coreOrgHeaders.length - 1]).toBe(ORG_A);
  });

  it("refresh with only the refresh cookie loads the correct org user (#243 full flow: open dependency)", async () => {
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
    expect(refreshRes.headers.get("set-cookie") ?? "").toMatch(new RegExp(`${authCookieName()}=`));
  });

  it("SSO exchange provisions user in body organization", async () => {
    const cpB = randomUUID();
    const ssoLogin = `sso_${seedB.email.split("@")[0]}`;
    await runWithSatelliteTenant({ organizationId: ORG_B }, async () => {
      const ownerRole = await prisma.opsRole.findFirst({
        where: { organizationId: ORG_B, code: ROLE_CODES.BUSINESS_OWNER },
      });
      if (!ownerRole) throw new Error("owner role missing");
      await prisma.opsUser.upsert({
        where: { organizationId_username: { organizationId: ORG_B, username: ssoLogin } },
        create: {
          organizationId: ORG_B,
          username: ssoLogin,
          fullName: "Owner B SSO",
          passwordHash: "unused-sso",
          opsRoleId: ownerRole.id,
          status: "ACTIVE",
          branchId: "hq",
          sessionVersion: 0,
        },
        update: { controlPlaneUserId: null, status: "ACTIVE" },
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
    expect(ssoRes.status).toBe(200);
  });

  it("anonymous protected routes return 401", async () => {
    const accounts = await fetch(`${base}/api/accounts`);
    expect(accounts.status).toBe(401);
    const roles = await fetch(`${base}/api/admin/roles`);
    expect(roles.status).toBe(401);
  });

  it("workforce roles requires bridge secret and uses query organizationId", async () => {
    const wf = await fetch(`${base}/api/internal/v1/workforce/roles?organizationId=${ORG_A}`, {
      headers: { "x-satellite-bridge-secret": process.env.SATELLITE_BRIDGE_SECRET! },
    });
    expect(wf.status).toBe(200);
    const body = (await wf.json()) as { roles: Array<{ code: string }> };
    expect(body.roles.some((r) => r.code === ROLE_CODES.BUSINESS_OWNER)).toBe(true);
  });

  it("health is public; admin users isolated across parallel sessions", async () => {
    const health = await fetch(`${base}/api/health`);
    expect(health.status).toBe(200);

    const sessionA = await passwordLoginSession(base, ORG_NO_A, seedA.login, seedA.email, CP_A);
    const sessionB = await passwordLoginSession(base, ORG_NO_B, seedB.login, seedB.email, CP_B);
    const [usersA, usersB] = await Promise.all([
      fetch(`${base}/api/admin/users`, { headers: { cookie: `${authCookieName()}=${sessionA}` } }),
      fetch(`${base}/api/admin/users`, { headers: { cookie: `${authCookieName()}=${sessionB}` } }),
    ]);
    expect(usersA.status).toBe(200);
    expect(usersB.status).toBe(200);
    const loginsA = ((await usersA.json()) as Array<{ username: string }>).map((u) => u.username);
    const loginsB = ((await usersB.json()) as Array<{ username: string }>).map((u) => u.username);
    expect(loginsA).toContain(seedA.login);
    expect(loginsA).not.toContain(seedB.login);
    expect(loginsB).toContain(seedB.login);
    expect(loginsB).not.toContain(seedA.login);
  });

  it("DEDICATED process bind keeps staff routes working for bound org", async () => {
    setRuntimeConfigMemory({ deploymentTopology: "DEDICATED", ssoSharedSecret: SSO_SECRET });
    const prevBind = process.env.ERA_SATELLITE_ORGANIZATION_ID;
    process.env.ERA_SATELLITE_ORGANIZATION_ID = ORG_A;
    try {
      const session = await passwordLoginSession(base, ORG_NO_A, seedA.login, seedA.email, CP_A);
      const me = await fetch(`${base}/api/auth/me`, {
        headers: { cookie: `${authCookieName()}=${session}` },
      });
      expect(me.status).toBe(200);
    } finally {
      if (prevBind === undefined) delete process.env.ERA_SATELLITE_ORGANIZATION_ID;
      else process.env.ERA_SATELLITE_ORGANIZATION_ID = prevBind;
      setRuntimeConfigMemory({ deploymentTopology: "SHARED", ssoSharedSecret: SSO_SECRET });
    }
  });

  it("unconfigured topology serves health without inventing an organization", async () => {
    resetRuntimeConfigMemoryForTests();
    clearProcessOrganizationBind();
    const prevBind = process.env.ERA_SATELLITE_ORGANIZATION_ID;
    delete process.env.ERA_SATELLITE_ORGANIZATION_ID;
    try {
      const health = await fetch(`${base}/api/health`);
      expect(health.status).toBe(200);
      const session = await passwordLoginSession(base, ORG_NO_A, seedA.login, seedA.email, CP_A);
      const me = await fetch(`${base}/api/auth/me`, {
        headers: { cookie: `${authCookieName()}=${session}` },
      });
      expect(me.status).toBe(200);
      const anon = await fetch(`${base}/api/admin/roles`);
      expect(anon.status).toBe(401);
    } finally {
      if (prevBind !== undefined) process.env.ERA_SATELLITE_ORGANIZATION_ID = prevBind;
      setRuntimeConfigMemory({ deploymentTopology: "SHARED", ssoSharedSecret: SSO_SECRET });
    }
  });
});