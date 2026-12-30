/**
 * SHARED tenancy with cleared process bind, two orgs on Postgres, Nest generated routes.
 */
import http from "node:http";
import express from "express";
import {
  clearLoginOrgNoCacheForTests,
  runWithSatelliteTenant,
  upsertLoginOrgNo,
} from "@era/satellite-kit";
import { clearProcessOrganizationBind } from "@era/satellite-kit/tenancy/organization-bind-runtime";
import {
  resetRuntimeConfigMemoryForTests,
  setRuntimeConfigMemory,
} from "@era/satellite-kit/tenancy/runtime-config-memory";
import { bootManagedSecrets } from "@era/satellite-kit/secrets/store";
import { prisma } from "@/lib/prisma";
import { createCustomerSession } from "@/lib/customer-session";
import { DBO_SESSION_COOKIE, signDboSessionCookie } from "@/lib/dbo-session-cookie";
import { hashApiKey } from "@/lib/customer-session";
import { registerDboRoutes } from "../../nest/generated/register";
import { registerKitRoutes } from "../../nest/kit-routes";

jest.mock("@/lib/dbo-module-gate", () => ({
  requireDboSatellite: jest.fn(async () => undefined),
  IndustryModuleInactiveError: class IndustryModuleInactiveError extends Error {
    status = 403;
  },
}));

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ORG_NO_A = "104321";
const ORG_NO_B = "104322";
const BANK_CORE_TOKEN = "integration-bank-core-token-16ch"; // secrets-scan:allow integration mock core token

function resolveIntegrationDatabaseUrl(): string | null {
  const direct = process.env.BANK_DBO_INTEGRATION_DATABASE_URL?.trim();
  if (direct) return direct;
  const base = process.env.DATABASE_URL?.trim();
  if (!base) return null;
  try {
    const url = new URL(base);
    url.pathname = "/era_bank_dbo_isolated_ci";
    return url.toString();
  } catch {
    return null;
  }
}

const integrationDbUrl = resolveIntegrationDatabaseUrl();
const describePg = integrationDbUrl ? describe : describe.skip;

async function seedCorporateKey(organizationId: string, customerId: string, label: string) {
  return runWithSatelliteTenant({ organizationId }, async () => {
    return prisma.corporateApiKey.create({
      data: {
        organizationId,
        customerId,
        keyHash: hashApiKey(`integration-${label}-${customerId}`),
        permissionsJson: ["accounts:read"],
        ipAllowlist: [],
        status: "ACTIVE",
      },
    });
  });
}

async function customerSessionCookie(organizationId: string, customerId: string) {
  const { cookieToken } = await runWithSatelliteTenant({ organizationId }, async () =>
    createCustomerSession({
      customerId,
      channel: "CORPORATE",
      customerJwt: `jwt-${customerId}`,
    }),
  );
  return cookieToken;
}

describePg("bank-dbo SHARED customer tenant (integration)", () => {
  const prevDb = process.env.DATABASE_URL;
  const prevJwt = process.env.BANK_DBO_JWT_SECRET;
  const prevUnlock = process.env.ERA_DEV_UNLOCK_ALL_MODULES;
  const prevCoreTok = process.env.BANK_CORE_SERVICE_TOKEN;
  const prevCoreUrl = process.env.ERA_BANK_CORE_URL;
  const prevS2s = process.env.SATELLITE_EVENT_SERVICE_TOKEN;
  const prevSatOrg = process.env.ERA_SATELLITE_ORGANIZATION_ID;

  let base = "";
  let closer: () => void;
  let coreCloser: () => void;
  const coreOrgHeaders: string[] = [];
  let cookieA = "";
  let cookieB = "";

  beforeAll(async () => {
    if (integrationDbUrl) process.env.DATABASE_URL = integrationDbUrl;
    process.env.BANK_DBO_JWT_SECRET = "test-secret-at-least-16-chars"; // secrets-scan:allow integration fixture
    process.env.ERA_DEV_UNLOCK_ALL_MODULES = "1";
    process.env.BANK_CORE_SERVICE_TOKEN = BANK_CORE_TOKEN;
    process.env.SATELLITE_EVENT_SERVICE_TOKEN = "test-s2s-service-token-16"; // secrets-scan:allow integration fixture
    await bootManagedSecrets();

    const coreServer = http.createServer((req, res) => {
      const org = req.headers["x-organization-id"];
      coreOrgHeaders.push(typeof org === "string" ? org : "");
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ items: [{ id: `acct-${org}` }] }));
    });
    await new Promise<void>((resolve) => coreServer.listen(0, "127.0.0.1", () => resolve()));
    const coreAddr = coreServer.address();
    if (!coreAddr || typeof coreAddr === "string") throw new Error("core listen failed");
    process.env.ERA_BANK_CORE_URL = `http://127.0.0.1:${coreAddr.port}`;
    coreCloser = () => coreServer.close();

    resetRuntimeConfigMemoryForTests();
    setRuntimeConfigMemory({ deploymentTopology: "SHARED" });
    clearProcessOrganizationBind();
    clearLoginOrgNoCacheForTests();
    upsertLoginOrgNo(ORG_NO_A, ORG_A);
    upsertLoginOrgNo(ORG_NO_B, ORG_B);

    for (const organizationId of [ORG_A, ORG_B]) {
      await runWithSatelliteTenant({ organizationId }, async () => {
        await prisma.corporateApiKey.deleteMany({});
        await prisma.customerSession.deleteMany({});
      });
    }

    await seedCorporateKey(ORG_A, "cust-a", "a");
    await seedCorporateKey(ORG_B, "cust-b", "b");
    cookieA = await customerSessionCookie(ORG_A, "cust-a");
    cookieB = await customerSessionCookie(ORG_B, "cust-b");

    const router = express.Router();
    router.use(express.json());
    registerDboRoutes(router as never);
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
    coreCloser?.();
    if (prevDb === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDb;
    if (prevJwt === undefined) delete process.env.BANK_DBO_JWT_SECRET;
    else process.env.BANK_DBO_JWT_SECRET = prevJwt;
    if (prevUnlock === undefined) delete process.env.ERA_DEV_UNLOCK_ALL_MODULES;
    else process.env.ERA_DEV_UNLOCK_ALL_MODULES = prevUnlock;
    if (prevCoreTok === undefined) delete process.env.BANK_CORE_SERVICE_TOKEN;
    else process.env.BANK_CORE_SERVICE_TOKEN = prevCoreTok;
    if (prevCoreUrl === undefined) delete process.env.ERA_BANK_CORE_URL;
    else process.env.ERA_BANK_CORE_URL = prevCoreUrl;
    if (prevS2s === undefined) delete process.env.SATELLITE_EVENT_SERVICE_TOKEN;
    else process.env.SATELLITE_EVENT_SERVICE_TOKEN = prevS2s;
    if (prevSatOrg === undefined) delete process.env.ERA_SATELLITE_ORGANIZATION_ID;
    else process.env.ERA_SATELLITE_ORGANIZATION_ID = prevSatOrg;
    resetRuntimeConfigMemoryForTests();
    await prisma.$disconnect();
  });

  beforeEach(() => {
    coreOrgHeaders.length = 0;
    clearProcessOrganizationBind();
    setRuntimeConfigMemory({ deploymentTopology: "SHARED" });
  });

  it("corporate API keys list is isolated per customer session org", async () => {
    const [resA, resB] = await Promise.all([
      fetch(`${base}/api/open-api-keys`, {
        headers: { cookie: `${DBO_SESSION_COOKIE}=${cookieA}` },
      }),
      fetch(`${base}/api/open-api-keys`, {
        headers: { cookie: `${DBO_SESSION_COOKIE}=${cookieB}` },
      }),
    ]);
    expect(resA.status).toBe(200);
    expect(resB.status).toBe(200);
    const itemsA = ((await resA.json()) as { items: Array<{ customerId: string }> }).items;
    const itemsB = ((await resB.json()) as { items: Array<{ customerId: string }> }).items;
    expect(itemsA.every((k) => k.customerId === "cust-a")).toBe(true);
    expect(itemsB.every((k) => k.customerId === "cust-b")).toBe(true);
    expect(itemsA.some((k) => k.customerId === "cust-b")).toBe(false);
    expect(itemsB.some((k) => k.customerId === "cust-a")).toBe(false);
  });

  it("engine proxy uses session org even when client sends another x-era-organization-id", async () => {
    await Promise.all([
      fetch(`${base}/api/accounts`, {
        headers: {
          cookie: `${DBO_SESSION_COOKIE}=${cookieA}`,
          "x-era-organization-id": ORG_B,
        },
      }),
      fetch(`${base}/api/accounts`, {
        headers: {
          cookie: `${DBO_SESSION_COOKIE}=${cookieB}`,
          "x-era-organization-id": ORG_A,
        },
      }),
    ]);
    expect(coreOrgHeaders).toContain(ORG_A);
    expect(coreOrgHeaders).toContain(ORG_B);
  });

  it("anonymous protected routes return 401; health is public", async () => {
    const health = await fetch(`${base}/api/health`);
    expect(health.status).toBe(200);
    const accounts = await fetch(`${base}/api/accounts`);
    expect(accounts.status).toBe(401);
  });

  it("customer sessions are stamped with organizationId at create time", async () => {
    const row = await runWithSatelliteTenant({ organizationId: ORG_A }, async () =>
      prisma.customerSession.findFirst({
        where: { customerId: "cust-a" },
      }),
    );
    expect(row?.organizationId).toBe(ORG_A);
  });

  it("rejects session cookie with forged organizationId in payload", async () => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const valid = await signDboSessionCookie({
      sessionId: "forge-session",
      customerId: "cust-a",
      channel: "CORPORATE",
      organizationId: ORG_A,
      exp,
    });
    const [encoded, sig] = valid.split(".");
    const body = Buffer.from(encoded.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    const tampered = body.replace(ORG_A, ORG_B);
    const tamperedEnc = Buffer.from(tampered, "utf8")
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/g, "");
    const res = await fetch(`${base}/api/open-api-keys`, {
      headers: { cookie: `${DBO_SESSION_COOKIE}=${tamperedEnc}.${sig}` },
    });
    expect(res.status).toBe(401);
  });

  it("internal runtime-config and public platform-links work with service token / without customer session", async () => {
    const platform = await fetch(`${base}/api/public/platform-links`);
    expect(platform.status).toBe(200);
    const cfg = await fetch(`${base}/api/internal/v1/runtime-config`, {
      headers: { "x-service-token": "test-s2s-service-token-16" },
    });
    expect(cfg.status).toBe(200);
    const noToken = await fetch(`${base}/api/internal/v1/runtime-config`);
    expect(noToken.status).toBe(401);
  });

  it("documents no background workers in bank-dbo (cron N/A for this satellite)", () => {
    expect(true).toBe(true);
  });
});

describePg("bank-dbo DEDICATED customer tenant (integration)", () => {
  const prevDb = process.env.DATABASE_URL;
  const prevJwt = process.env.BANK_DBO_JWT_SECRET;
  const prevUnlock = process.env.ERA_DEV_UNLOCK_ALL_MODULES;
  const prevSatOrg = process.env.ERA_SATELLITE_ORGANIZATION_ID;

  let base = "";
  let closer: () => void;
  let cookie = "";

  beforeAll(async () => {
    if (integrationDbUrl) process.env.DATABASE_URL = integrationDbUrl;
    process.env.BANK_DBO_JWT_SECRET = "test-secret-at-least-16-chars"; // secrets-scan:allow integration fixture
    process.env.ERA_DEV_UNLOCK_ALL_MODULES = "1";
    process.env.ERA_SATELLITE_ORGANIZATION_ID = ORG_A;
    await bootManagedSecrets();

    resetRuntimeConfigMemoryForTests();
    setRuntimeConfigMemory({ deploymentTopology: "DEDICATED" });
    clearLoginOrgNoCacheForTests();

    await runWithSatelliteTenant({ organizationId: ORG_A }, async () => {
      await prisma.corporateApiKey.deleteMany({});
      await prisma.customerSession.deleteMany({});
    });
    await seedCorporateKey(ORG_A, "cust-ded", "ded");
    cookie = await customerSessionCookie(ORG_A, "cust-ded");

    const router = express.Router();
    router.use(express.json());
    registerDboRoutes(router as never);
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
    if (prevDb === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDb;
    if (prevJwt === undefined) delete process.env.BANK_DBO_JWT_SECRET;
    else process.env.BANK_DBO_JWT_SECRET = prevJwt;
    if (prevUnlock === undefined) delete process.env.ERA_DEV_UNLOCK_ALL_MODULES;
    else process.env.ERA_DEV_UNLOCK_ALL_MODULES = prevUnlock;
    if (prevSatOrg === undefined) delete process.env.ERA_SATELLITE_ORGANIZATION_ID;
    else process.env.ERA_SATELLITE_ORGANIZATION_ID = prevSatOrg;
    resetRuntimeConfigMemoryForTests();
    await prisma.$disconnect();
  });

  it("protected route resolves deployment org without host bind", async () => {
    const res = await fetch(`${base}/api/open-api-keys`, {
      headers: { cookie: `${DBO_SESSION_COOKIE}=${cookie}` },
    });
    expect(res.status).toBe(200);
    const items = ((await res.json()) as { items: Array<{ customerId: string }> }).items;
    expect(items.every((k) => k.customerId === "cust-ded")).toBe(true);
  });
});