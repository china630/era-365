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
  return { ...actual, ...staffAuth };
});

import {
  verifyStaffCredentialsWithOrchestrator,
  resolveOrchestratorStaffUserIdByEmail,
} from "@era/satellite-kit";
import { register as registerAuthLogin } from "../../nest/generated/auth_login";
import { register as registerAuthSso } from "../../nest/generated/auth_sso_exchange";
import { register as registerLeads } from "../../nest/generated/leads";

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ORG_NO_A = "104221";
const ORG_NO_B = "104222";
const CP_A = "00000000-0000-4000-8000-00000000a001";
const CP_B = "00000000-0000-4000-8000-00000000b002";
const SSO_SECRET = "test-sso-secret-16ch"; // secrets-scan:allow integration SSO fixture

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

type Seed = { userId: string; login: string; email: string; leadId: string };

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
    return { userId: user.id, login, email, leadId: lead.id };
  });
}

describePg("crm SHARED auth tenant (integration)", () => {
  const prevAuth = process.env.AUTH_JWT_SECRET;
  const prevSso = process.env.ERA_SSO_SHARED_SECRET;
  const prevUnlock = process.env.ERA_DEV_UNLOCK_ALL_MODULES;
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

    seedA = await seedOrg(ORG_A, "a", CP_A);
    seedB = await seedOrg(ORG_B, "b", null);

    const router = express.Router();
    router.use(express.json());
    registerAuthLogin(router as never);
    registerAuthSso(router as never);
    registerLeads(router as never);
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
        password: "x", // secrets-scan:allow integration mock password (orchestrator verify is mocked)
        orgNo: ORG_NO_A,
      }),
    });
    const loginText = await loginRes.text();
    if (loginRes.status !== 200) {
      throw new Error(`login failed: ${loginRes.status} ${loginText}`);
    }
    const setCookie = loginRes.headers.get("set-cookie") ?? "";
    const session = setCookie.match(new RegExp(`${authCookieName()}=([^;]+)`))?.[1];
    expect(session).toBeTruthy();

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
});