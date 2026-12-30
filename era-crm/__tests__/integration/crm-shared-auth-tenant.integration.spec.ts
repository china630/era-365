/**
 * SHARED tenancy with cleared process bind, two orgs on Postgres, Nest generated routes.
 */
import express from "express";
import { createHmac, randomBytes, randomUUID } from "crypto";
import { encryptSecretsJson } from "@era/integrations-kit";
import {
  authCookieName,
  runWithSatelliteTenant,
  upsertLoginOrgNo,
  clearLoginOrgNoCacheForTests,
  resolveVerifiedSsoFinanceRole,
} from "@era/satellite-kit";
import { clearProcessOrganizationBind } from "@era/satellite-kit/tenancy/organization-bind-runtime";
import {
  resetRuntimeConfigMemoryForTests,
  setRuntimeConfigMemory,
} from "@era/satellite-kit/tenancy/runtime-config-memory";
import { prisma } from "@/lib/prisma";
import { ensureSystemRoles } from "@/lib/auth/ensure-system-crm-roles";
import { ensureCrmTenant } from "@/lib/ensure-crm-tenant";
import { OWNER_ROLE_CODE } from "@/lib/auth/permission-check";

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
  };
});

import {
  verifyStaffCredentialsWithOrchestrator,
  resolveOrchestratorStaffUserIdByEmail,
  fetchPoolOrganizationIdsFromOrch,
} from "@era/satellite-kit";
import { registerCrmRoutes } from "../../nest/generated/register";
import { registerKitRoutes } from "../../nest/kit-routes";
import { registerIntegrationsRoutes } from "../../nest/integrations-routes";
import { runOutboxWorkerTick } from "@/lib/integrations/outbox.worker";
import { resetCrmWorkerOrganizationListCacheForTests } from "@/lib/integrations/worker-tenant";
import { resetCrmIntegrationsKekMemoryForTests } from "@/lib/integrations/crm-kek";

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ORG_NO_A = "104221";
const ORG_NO_B = "104222";
const CP_A = "00000000-0000-4000-8000-00000000a001";
const CP_B = "00000000-0000-4000-8000-00000000b002";
const SSO_SECRET = "test-sso-secret-16ch"; // secrets-scan:allow integration SSO fixture
const ICS_FEED_TOKEN = "integration-ics-token-16ch"; // secrets-scan:allow integration ICS fixture

function resolveIntegrationDatabaseUrl(): string | null {
  const direct = process.env.CRM_INTEGRATION_DATABASE_URL?.trim();
  if (direct) return direct;
  const base = process.env.DATABASE_URL?.trim();
  if (!base) return null;
  try {
    const url = new URL(base);
    url.pathname = "/era_crm_isolated_ci";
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

function leadIdsFromListBody(body: unknown): string[] {
  const rows = Array.isArray(body)
    ? body
    : ((body as { items?: Array<{ id: string }> }).items ?? []);
  return rows.map((l) => l.id);
}

type Seed = {
  userId: string;
  login: string;
  email: string;
  leadId: string;
  webhookPublicId: string;
};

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
    await ensureCrmTenant(organizationId, `CRM ${suffix}`);
    await ensureSystemRoles(prisma, organizationId);
    const owner = await prisma.role.findFirst({
      where: { organizationId, code: OWNER_ROLE_CODE },
    });
    if (!owner) throw new Error("owner role missing");
    const emailLocal = `owner-${suffix}`;
    const email = `${emailLocal}@example.com`;
    /** Kit SSO exchange looks up `sso_<local-part>` — align seed login for SSO orgs. */
    const login =
      cpUserId == null && suffix === "b" ? `sso_${emailLocal}` : `owner-${suffix}`;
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
    await prisma.lead.deleteMany({ where: { organizationId } });
    const lead = await prisma.lead.create({
      data: {
        organizationId,
        title: `Lead ${suffix}`,
        ownerId: user.id,
        prospectType: "CUSTOMER",
        contactRef: `contact-${suffix}-${organizationId.slice(0, 8)}`,
      },
    });
    const webhookPublicId = `wh-int-${suffix}-${organizationId.slice(0, 8)}`;
    await prisma.integrationConnection.deleteMany({
      where: { organizationId, providerKey: { in: ["ics_feed", "webchat"] } },
    });
    await prisma.integrationConnection.create({
      data: {
        organizationId,
        providerKey: "ics_feed",
        category: "CALENDAR",
        displayName: `ICS ${suffix}`,
        publicId: `ics-pub-${suffix}`,
        enabled: true,
        secretsEnc: encryptSecretsJson({ feedToken: ICS_FEED_TOKEN }),
      },
    });
    await prisma.integrationConnection.create({
      data: {
        organizationId,
        providerKey: "webchat",
        category: "WEB_CHAT",
        displayName: `Webchat ${suffix}`,
        publicId: webhookPublicId,
        enabled: true,
        secretsEnc: encryptSecretsJson({ webhookSecret: `whsec-${suffix}-16ch` }),
      },
    });
    return { userId: user.id, login, email, leadId: lead.id, webhookPublicId };
  });
}

describePg("crm SHARED auth tenant (integration)", () => {
  const prevAuth = process.env.AUTH_JWT_SECRET;
  const prevSso = process.env.ERA_SSO_SHARED_SECRET;
  const prevUnlock = process.env.ERA_DEV_UNLOCK_ALL_MODULES;
  const prevKek = process.env.CRM_INTEGRATIONS_KEK;
  let seedA: Seed;
  let seedB: Seed;
  let base = "";
  let closer: () => void;

  beforeAll(async () => {
    process.env.AUTH_JWT_SECRET = "test-auth-secret-16ch"; // secrets-scan:allow test fixture
    process.env.ERA_SSO_SHARED_SECRET = SSO_SECRET;
    process.env.ERA_DEV_UNLOCK_ALL_MODULES = "1";
    resetRuntimeConfigMemoryForTests();
    setRuntimeConfigMemory({ deploymentTopology: "SHARED", ssoSharedSecret: SSO_SECRET });
    clearProcessOrganizationBind();
    clearLoginOrgNoCacheForTests();
    upsertLoginOrgNo(ORG_NO_A, ORG_A);
    upsertLoginOrgNo(ORG_NO_B, ORG_B);
    process.env.CRM_INTEGRATIONS_KEK = randomBytes(32).toString("base64");
    resetCrmIntegrationsKekMemoryForTests();
    (fetchPoolOrganizationIdsFromOrch as jest.Mock).mockResolvedValue([ORG_A, ORG_B]);

    seedA = await seedOrg(ORG_A, "a", CP_A);
    seedB = await seedOrg(ORG_B, "b", null);

    const router = express.Router();
    router.use(express.json());
    registerCrmRoutes(router as never);
    registerKitRoutes(router);
    registerIntegrationsRoutes(router);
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
    if (prevKek === undefined) delete process.env.CRM_INTEGRATIONS_KEK;
    else process.env.CRM_INTEGRATIONS_KEK = prevKek;
    resetCrmIntegrationsKekMemoryForTests();
    resetRuntimeConfigMemoryForTests();
    await prisma.$disconnect();
  });

  beforeEach(() => {
    clearProcessOrganizationBind();
    clearLoginOrgNoCacheForTests();
    upsertLoginOrgNo(ORG_NO_A, ORG_A);
    upsertLoginOrgNo(ORG_NO_B, ORG_B);
    jest.clearAllMocks();
  });

  it("password login binds tenant and lists only that org leads", async () => {
    const session = await passwordLoginSession(
      base,
      ORG_NO_A,
      seedA.login,
      seedA.email,
      CP_A,
    );

    const leadsRes = await fetch(`${base}/api/leads`, {
      headers: {
        cookie: `${authCookieName()}=${session}`,
        "x-era-pathname": "/api/leads",
        "x-era-method": "GET",
      },
    });
    expect(leadsRes.status).toBe(200);
    const ids = leadIdsFromListBody(await leadsRes.json());
    expect(ids).toContain(seedA.leadId);
    expect(ids).not.toContain(seedB.leadId);
  });

  it("SSO exchange resolves orchestrator staff id and scopes leads to org B", async () => {
    await runWithSatelliteTenant({ organizationId: ORG_B }, async () => {
      await prisma.user.update({
        where: { organizationId_login: { organizationId: ORG_B, login: seedB.login } },
        data: { controlPlaneUserId: null },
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
    const ssoText = await ssoRes.text();
    if (ssoRes.status !== 200) throw new Error(`sso failed: ${ssoRes.status} ${ssoText}`);
    const cookie = ssoRes.headers.get("set-cookie") ?? "";
    const session = cookie.match(new RegExp(`${authCookieName()}=([^;]+)`))?.[1];
    expect(session).toBeTruthy();
    expect(resolveOrchestratorStaffUserIdByEmail).toHaveBeenCalled();

    const leadsRes = await fetch(`${base}/api/leads`, {
      headers: {
        cookie: `${authCookieName()}=${session}`,
        "x-era-pathname": "/api/leads",
        "x-era-method": "GET",
      },
    });
    expect(leadsRes.status).toBe(200);
    const ids = leadIdsFromListBody(await leadsRes.json());
    expect(ids).toContain(seedB.leadId);
    expect(ids).not.toContain(seedA.leadId);
  });

  it("does not return permission-catalog 403 on auth/kit routes when a valid session cookie is present", async () => {
    const session = await passwordLoginSession(
      base,
      ORG_NO_A,
      seedA.login,
      seedA.email,
      CP_A,
    );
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

  it("ICS and webhook hooks resolve tenant by token/publicId in SHARED (404 when unknown)", async () => {
    const unknownIcs = await fetch(`${base}/api/integrations/ics/does-not-exist-token`);
    expect(unknownIcs.status).toBe(404);

    const knownIcs = await fetch(`${base}/api/integrations/ics/${ICS_FEED_TOKEN}`);
    expect(knownIcs.status).toBe(200);
    const body = await knownIcs.text();
    expect(body).toContain("BEGIN:VCALENDAR");

    const unknownHookChallenge = await fetch(
      `${base}/api/integrations/hooks/webchat/unknown-public-id/challenge`,
    );
    expect(unknownHookChallenge.status).toBe(200);

    const unknownHookPost = await fetch(
      `${base}/api/integrations/hooks/webchat/unknown-public-id`,
      { method: "POST", headers: { "content-type": "application/json" }, body: "{}" },
    );
    expect(unknownHookPost.status).toBe(404);
  });

  it("outbox worker tick runs in SHARED when orchestrator pool lists orgs", async () => {
    resetCrmWorkerOrganizationListCacheForTests();
    (fetchPoolOrganizationIdsFromOrch as jest.Mock).mockResolvedValueOnce([ORG_A]);
    const tick = await runOutboxWorkerTick();
    expect(tick).toBe("ran");
    expect(fetchPoolOrganizationIdsFromOrch).toHaveBeenCalled();
  });

  it("outbox worker idles in SHARED when pool registry is empty or fails", async () => {
    resetCrmWorkerOrganizationListCacheForTests();
    (fetchPoolOrganizationIdsFromOrch as jest.Mock).mockRejectedValueOnce(
      new Error("registry unavailable"),
    );
    const tick = await runOutboxWorkerTick();
    expect(tick).toBe("idle");
    resetCrmWorkerOrganizationListCacheForTests();
    (fetchPoolOrganizationIdsFromOrch as jest.Mock).mockResolvedValueOnce([]);
    const tick2 = await runOutboxWorkerTick();
    expect(tick2).toBe("idle");
  });

  it("DEDICATED-style single org bind still processes worker tick when topology is not SHARED", async () => {
    setRuntimeConfigMemory({ deploymentTopology: "DEDICATED", ssoSharedSecret: SSO_SECRET });
    const prevBind = process.env.ERA_SATELLITE_ORGANIZATION_ID;
    process.env.ERA_SATELLITE_ORGANIZATION_ID = ORG_A;
    try {
      const tick = await runOutboxWorkerTick();
      expect(tick).toBe("ran");
    } finally {
      if (prevBind === undefined) delete process.env.ERA_SATELLITE_ORGANIZATION_ID;
      else process.env.ERA_SATELLITE_ORGANIZATION_ID = prevBind;
      setRuntimeConfigMemory({ deploymentTopology: "SHARED", ssoSharedSecret: SSO_SECRET });
      (fetchPoolOrganizationIdsFromOrch as jest.Mock).mockResolvedValue([ORG_A, ORG_B]);
    }
  });
});