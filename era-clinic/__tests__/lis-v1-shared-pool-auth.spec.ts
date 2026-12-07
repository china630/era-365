/**
 * SHARED pool: ERA_SATELLITE_ORGANIZATION_ID is unset and there is no ALS
 * until the connector row is known.
 *
 * Existing LIS tests never executed this shape. `lis-connector-auth.spec.ts`
 * only checks crypto helpers. `lis-v1-tenant.spec.ts` is a source scan that
 * the handler body calls `withLisTenant`, but `authenticateLisConnector` runs
 * before that wrapper. Other specs mock `@/lib/prisma` with plain jest.fn()s,
 * so the tenant extension never runs, and clinic Jest replaces
 * `@era/satellite-kit` with a stub ALS that is not the extension's ALS.
 * Dedicated boots also set ERA_SATELLITE_ORGANIZATION_ID, which satisfies the
 * extension without a request tenant.
 *
 * This file keeps the real `createSatelliteTenantExtension` on `prisma` and a
 * separate tokenHash lookup that does not enter that extension.
 */
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { HttpException } from "@nestjs/common";
import type { Request, Response } from "express";
import { mintLisConnectorToken, sha256Hex } from "@/domain/lis/lis-crypto";

const nodeRequire = createRequire(__filename);
const realTenant = nodeRequire("../../packages/satellite-kit/dist/tenancy/satellite-tenant-context.js") as {
  runWithSatelliteTenant: <T>(ctx: { organizationId?: string }, fn: () => T) => T;
};
const realBind = nodeRequire("../../packages/satellite-kit/dist/tenancy/organization-bind-runtime.js") as {
  clearProcessOrganizationBind: () => void;
  resetOrganizationBindRuntimeForTests: () => void;
};

const STORE_KEY = Symbol.for("era.clinic.lis-pool-auth-test-store");

type ConnectorStatus = "PENDING" | "ACTIVE" | "REVOKED" | "REJECTED";

type ConnectorRow = {
  id: string;
  organizationId: string;
  name: string;
  tokenHash: string | null;
  hmacRequired: boolean;
  status: ConnectorStatus;
  statusReason: string | null;
  lastSeenAt?: Date | null;
  appVersion?: string | null;
  printerName?: string | null;
  printerLanguage?: string | null;
  lastHeartbeatJson?: string | null;
  updateStatus?: string | null;
};

type DeviceRow = {
  id: string;
  organizationId: string;
  connectorId: string;
  name: string;
  profileJson: string;
  profileVersion: number;
  sendMode: string;
  hostQueryEnabled: boolean;
  resultReleaseMode: string;
  templateKey: string | null;
  templateVersion: string | null;
  profileStatus: string;
  config: string | null;
  active: boolean;
  codeMaps: unknown[];
};

type TenantRow = { organizationId: string; code?: string; name?: string };

type Store = {
  connectors: ConnectorRow[];
  devices: DeviceRow[];
  tenants: TenantRow[];
  systemConfig: { key: string; value: string }[];
};

function testStore(): Store {
  const g = globalThis as Record<symbol, Store | undefined>;
  if (!g[STORE_KEY]) {
    g[STORE_KEY] = { connectors: [], devices: [], tenants: [], systemConfig: [] };
  }
  return g[STORE_KEY]!;
}

jest.mock("@/lib/prisma", () => {
  const { Prisma, PrismaClient } = require("@prisma/client") as typeof import("@prisma/client");
  const { createSatelliteTenantExtension } = require("@era/satellite-kit/tenancy") as {
    createSatelliteTenantExtension: (prisma: unknown) => unknown;
  };
  if (!process.env.DATABASE_URL) {
    process.env.DATABASE_URL = "postgresql://127.0.0.1:5432/lis_pool_auth_unused";
  }
  const key = Symbol.for("era.clinic.lis-pool-auth-test-store");
  type Row = Record<string, unknown>;
  type Mem = {
    connectors: Row[];
    devices: Row[];
    tenants: Row[];
    systemConfig: Row[];
  };
  function mem(): Mem {
    const g = globalThis as Record<symbol, Mem | undefined>;
    if (!g[key]) {
      g[key] = { connectors: [], devices: [], tenants: [], systemConfig: [] };
    }
    return g[key]!;
  }
  function table(model: string): Row[] {
    const db = mem();
    if (model === "LisConnector") return db.connectors;
    if (model === "LisDevice") return db.devices;
    if (model === "Tenant") return db.tenants;
    if (model === "SystemConfig") return db.systemConfig;
    throw new Error(`lis pool auth test: unexpected model ${model}`);
  }
  function matchesWhere(row: Row, where: unknown): boolean {
    if (where == null) return true;
    if (typeof where !== "object") return false;
    const w = where as Record<string, unknown>;
    if (Array.isArray(w.AND)) return w.AND.every((part) => matchesWhere(row, part));
    if (Array.isArray(w.OR)) return w.OR.some((part) => matchesWhere(row, part));
    if (w.NOT) return !matchesWhere(row, w.NOT);
    for (const [field, expected] of Object.entries(w)) {
      if (field === "AND" || field === "OR" || field === "NOT") continue;
      const actual = row[field];
      if (
        expected &&
        typeof expected === "object" &&
        !Array.isArray(expected) &&
        !(expected instanceof Date)
      ) {
        const filter = expected as Record<string, unknown>;
        if ("equals" in filter) {
          if (actual !== filter.equals) return false;
          continue;
        }
        return false;
      }
      if (actual !== expected) return false;
    }
    return true;
  }
  function project(row: Row, select: unknown, include: unknown): Row {
    const withInclude = { ...row };
    if (include && typeof include === "object") {
      for (const rel of Object.keys(include as Record<string, unknown>)) {
        if (withInclude[rel] == null) withInclude[rel] = [];
      }
    }
    if (!select || typeof select !== "object") return withInclude;
    const out: Row = {};
    for (const [field, enabled] of Object.entries(select as Record<string, unknown>)) {
      if (enabled) out[field] = withInclude[field];
    }
    return out;
  }
  const memory = Prisma.defineExtension({
    name: "lis-pool-auth-memory",
    query: {
      $allModels: {
        async $allOperations({
          model,
          operation,
          args,
        }: {
          model: string;
          operation: string;
          args: Record<string, unknown> | undefined;
        }) {
          const rows = table(model);
          const a = args ?? {};
          const where = a.where;
          if (operation === "findMany") {
            let found = rows.filter((row) => matchesWhere(row, where));
            const orderBy = a.orderBy as { name?: "asc" | "desc" } | undefined;
            if (orderBy?.name) {
              const dir = orderBy.name === "desc" ? -1 : 1;
              found = [...found].sort(
                (left, right) => String(left.name ?? "").localeCompare(String(right.name ?? "")) * dir,
              );
            }
            return found.map((row) => project(row, a.select, a.include));
          }
          if (operation === "findFirst" || operation === "findFirstOrThrow" || operation === "findUnique" || operation === "findUniqueOrThrow") {
            const found = rows.find((row) => matchesWhere(row, where)) ?? null;
            if (!found && (operation === "findFirstOrThrow" || operation === "findUniqueOrThrow")) {
              throw new Error(`${model}.${operation} miss`);
            }
            return found ? project(found, a.select, a.include) : null;
          }
          if (operation === "update") {
            const found = rows.find((row) => matchesWhere(row, where));
            if (!found) throw new Error(`${model}.update miss`);
            const data = (a.data ?? {}) as Row;
            for (const [field, value] of Object.entries(data)) {
              if (value && typeof value === "object" && !Array.isArray(value) && !(value instanceof Date) && "set" in (value as Row)) {
                found[field] = (value as Row).set;
              } else {
                found[field] = value;
              }
            }
            return project(found, a.select, a.include);
          }
          throw new Error(`lis pool auth test: unsupported ${model}.${operation}`);
        },
      },
    },
  });
  const base = new PrismaClient();
  // First extension runs first. Tenant must see the call before the in-memory
  // stub; otherwise the stub returns rows with no organization bound.
  const tenantClient = base
    .$extends(createSatelliteTenantExtension(Prisma as never) as never)
    .$extends(memory);
  (globalThis as { __lisPoolAuthDisconnect?: () => Promise<void> }).__lisPoolAuthDisconnect =
    async () => {
      await base.$disconnect();
    };
  return {
    prisma: tenantClient,
    findLisConnectorByTokenHash: async (tokenHash: string) => {
      const row = mem().connectors.find((item) => item.tokenHash === tokenHash);
      if (!row) return null;
      return {
        id: row.id,
        organizationId: row.organizationId,
        status: row.status,
        hmacRequired: row.hmacRequired,
        tokenHash: row.tokenHash,
        statusReason: row.statusReason ?? null,
      };
    },
  };
});

import { prisma } from "@/lib/prisma";
import { resolveOrganizationIdFromPairCode } from "@/domain/lis/lis-connector-config.service";
import { LisV1Controller } from "../nest/native/controllers/lis_v1.controller";

const ORG_A = "00000000-0000-4000-8000-000000100001";
const ORG_B = "00000000-0000-4000-8000-000000200002";
const ENV_KEYS = [
  "ERA_SATELLITE_ORGANIZATION_ID",
  "ERA_BANK_ORGANIZATION_ID",
  "ORGANIZATION_ID",
  "ERA_DEPLOYMENT_TOPOLOGY",
] as const;
const savedEnv: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>> = {};

function device(partial: Pick<DeviceRow, "id" | "organizationId" | "connectorId" | "name">): DeviceRow {
  return {
    profileJson: "{}",
    profileVersion: 1,
    sendMode: "AUTO_SEND",
    hostQueryEnabled: false,
    resultReleaseMode: "confirm",
    templateKey: null,
    templateVersion: null,
    profileStatus: "UNVERIFIED",
    config: null,
    active: true,
    codeMaps: [],
    ...partial,
  };
}

function connector(partial: Pick<ConnectorRow, "id" | "organizationId" | "name" | "tokenHash" | "status"> & Partial<ConnectorRow>): ConnectorRow {
  return {
    hmacRequired: false,
    statusReason: null,
    lastSeenAt: null,
    ...partial,
  };
}

function bindRealTenant(): void {
  const kit = nodeRequire("@era/satellite-kit") as { runWithSatelliteTenant: typeof realTenant.runWithSatelliteTenant };
  kit.runWithSatelliteTenant = realTenant.runWithSatelliteTenant;
}

function unboundPool(): void {
  realBind.clearProcessOrganizationBind();
  realBind.resetOrganizationBindRuntimeForTests();
  delete process.env.ERA_DEPLOYMENT_TOPOLOGY;
  bindRealTenant();
}

function authHeaders(token: string): { authorization: string; timestamp: string } {
  return { authorization: `Bearer ${token}`, timestamp: String(Date.now()) };
}

function requestOf(body: unknown): Request {
  const rawBody = JSON.stringify(body ?? {});
  return { body, rawBody } as Request;
}

function responseOf(): Response & { headers: Record<string, string> } {
  const headers: Record<string, string> = {};
  return {
    headers,
    setHeader(name: string, value: string) {
      headers[name] = value;
    },
    status() {
      return this;
    },
  } as Response & { headers: Record<string, string> };
}

describe("LIS v1 shared pool auth", () => {
  const controller = new LisV1Controller();
  let tokenA = "";
  let tokenB = "";
  let tokenRevoked = "";
  let tokenHmac = "";

  beforeAll(() => {
    for (const key of ENV_KEYS) savedEnv[key] = process.env[key];
  });

  afterAll(async () => {
    for (const key of ENV_KEYS) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
    const disconnect = (globalThis as { __lisPoolAuthDisconnect?: () => Promise<void> }).__lisPoolAuthDisconnect;
    if (disconnect) await disconnect();
  });

  beforeEach(() => {
    unboundPool();
    const db = testStore();
    db.connectors.length = 0;
    db.devices.length = 0;
    db.tenants.length = 0;
    db.systemConfig.length = 0;
    tokenA = mintLisConnectorToken();
    tokenB = mintLisConnectorToken();
    tokenRevoked = mintLisConnectorToken();
    tokenHmac = mintLisConnectorToken();
    db.connectors.push(
      connector({
        id: "con-b",
        organizationId: ORG_B,
        name: "connector-b",
        tokenHash: sha256Hex(tokenB),
        status: "ACTIVE",
      }),
      connector({
        id: "con-revoked",
        organizationId: ORG_A,
        name: "connector-revoked",
        tokenHash: sha256Hex(tokenRevoked),
        status: "REVOKED",
        statusReason: "pulled",
      }),
      connector({
        id: "con-hmac",
        organizationId: ORG_A,
        name: "connector-hmac",
        tokenHash: sha256Hex(tokenHmac),
        status: "ACTIVE",
        hmacRequired: true,
      }),
      connector({
        id: "con-a",
        organizationId: ORG_A,
        name: "connector-a",
        tokenHash: sha256Hex(tokenA),
        status: "ACTIVE",
      }),
    );
    db.devices.push(
      device({ id: "dev-b", organizationId: ORG_B, connectorId: "con-b", name: "ORG-B-ANALYZER" }),
      device({ id: "dev-a", organizationId: ORG_A, connectorId: "con-a", name: "ORG-A-ANALYZER" }),
    );
    db.tenants.push({ organizationId: ORG_A, code: "a", name: "A" }, { organizationId: ORG_B, code: "b", name: "B" });
    const kit = nodeRequire("@era/satellite-kit") as {
      fetchPoolOrganizationIdsFromOrch: { mockReset: () => void; mockResolvedValue: (ids: string[]) => void };
      resolveLoginOrganizationId: () => Promise<{ miss: true }>;
    };
    kit.fetchPoolOrganizationIdsFromOrch.mockReset();
    kit.fetchPoolOrganizationIdsFromOrch.mockResolvedValue([]);
    kit.resolveLoginOrganizationId = async () => ({ miss: true });
  });

  it("tenant extension still rejects lisConnector reads when no org is bound", async () => {
    await expect(prisma.lisConnector.findFirst({ where: { tokenHash: sha256Hex(tokenA) } })).rejects.toMatchObject({
      name: "SatelliteOrganizationUnboundError",
      code: "SATELLITE_ORG_UNBOUND",
    });
  });

  it("config and heartbeat return 200 with only the token organization", async () => {
    const headers = authHeaders(tokenA);
    const res = responseOf();
    const config = await controller.config(requestOf(undefined), headers.authorization, undefined, headers.timestamp, res);
    expect(res.headers.ETag).toEqual(expect.any(String));
    expect(config.connector).toEqual({ id: "con-a", name: "connector-a" });
    expect(config.devices.map((item: { name: string }) => item.name)).toEqual(["ORG-A-ANALYZER"]);
    expect(config.sendPolicy.devices.map((item: { name: string }) => item.name)).toEqual(["ORG-A-ANALYZER"]);
    expect(JSON.stringify(config)).not.toContain("ORG-B-ANALYZER");
    expect(JSON.stringify(config)).not.toContain(ORG_B);

    const beat = await controller.heartbeat(
      requestOf({ appVersion: "0.4.7", devices: [], queueDepth: 0 }),
      headers.authorization,
      undefined,
      headers.timestamp,
      { appVersion: "0.4.7", devices: [], queueDepth: 0 },
    );
    expect(beat.commands).toEqual([]);
    expect(beat.configVersion).toEqual(expect.any(String));
    expect(beat.configVersion.length).toBeGreaterThan(0);
    expect(JSON.stringify(beat)).not.toContain("ORG-B-ANALYZER");
    expect(JSON.stringify(beat)).not.toContain(ORG_B);

    const db = testStore();
    expect(db.connectors.find((row) => row.id === "con-a")?.lastSeenAt).toBeInstanceOf(Date);
    expect(db.connectors.find((row) => row.id === "con-b")?.lastSeenAt).toBeNull();
    expect(db.connectors.find((row) => row.id === "con-revoked")?.lastSeenAt).toBeNull();

    const headersB = authHeaders(tokenB);
    const resB = responseOf();
    const configB = await controller.config(
      requestOf(undefined),
      headersB.authorization,
      undefined,
      headersB.timestamp,
      resB,
    );
    expect(configB.devices.map((item: { name: string }) => item.name)).toEqual(["ORG-B-ANALYZER"]);
    expect(JSON.stringify(configB)).not.toContain("ORG-A-ANALYZER");
    expect(JSON.stringify(configB)).not.toContain(ORG_A);
  });

  it("foreign, revoked, and bad HMAC tokens return 401", async () => {
    const res = responseOf();
    const foreign = authHeaders(mintLisConnectorToken());
    await expect(
      controller.config(requestOf(undefined), foreign.authorization, undefined, foreign.timestamp, res),
    ).rejects.toBeInstanceOf(HttpException);
    try {
      await controller.config(requestOf(undefined), foreign.authorization, undefined, foreign.timestamp, res);
      throw new Error("foreign token should have failed");
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(401);
      expect((err as HttpException).getResponse()).toMatchObject({ error: "Invalid connector token" });
    }

    const revoked = authHeaders(tokenRevoked);
    try {
      await controller.heartbeat(
        requestOf({ appVersion: "0.4.7", devices: [], queueDepth: 0 }),
        revoked.authorization,
        undefined,
        revoked.timestamp,
        { appVersion: "0.4.7", devices: [], queueDepth: 0 },
      );
      throw new Error("revoked token should have failed");
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(401);
      expect((err as HttpException).getResponse()).toMatchObject({
        error: "REVOKED",
        status: "REVOKED",
        statusReason: "pulled",
      });
    }

    const hmac = authHeaders(tokenHmac);
    try {
      await controller.config(requestOf(undefined), hmac.authorization, "sha256=00", hmac.timestamp, res);
      throw new Error("bad HMAC should have failed");
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(401);
      expect((err as HttpException).getResponse()).toMatchObject({ error: "Invalid HMAC signature" });
    }

    expect(testStore().connectors.find((row) => row.id === "con-a")?.lastSeenAt).toBeNull();
  });

  it("pair resolves a registry org inside the tenant and does not scan every tenant unbound", async () => {
    process.env.ERA_DEPLOYMENT_TOPOLOGY = "SHARED";
    const kit = nodeRequire("@era/satellite-kit") as {
      fetchPoolOrganizationIdsFromOrch: { mockResolvedValue: (ids: string[]) => void };
      resolveLoginOrganizationId: (orgNo: string) => Promise<{ organizationId: string } | { miss: true }>;
    };
    kit.resolveLoginOrganizationId = async () => ({ organizationId: ORG_A });
    kit.fetchPoolOrganizationIdsFromOrch.mockResolvedValue([]);
    await expect(resolveOrganizationIdFromPairCode("100001")).resolves.toBe(ORG_A);

    kit.resolveLoginOrganizationId = async () => ({ miss: true });
    kit.fetchPoolOrganizationIdsFromOrch.mockResolvedValue([ORG_B, ORG_A]);
    await expect(resolveOrganizationIdFromPairCode("100001")).resolves.toBe(ORG_A);
    kit.fetchPoolOrganizationIdsFromOrch.mockResolvedValue([ORG_B]);
    await expect(resolveOrganizationIdFromPairCode("100001")).resolves.toBeNull();
    testStore().tenants.length = 0;
    kit.fetchPoolOrganizationIdsFromOrch.mockResolvedValue([ORG_B, ORG_A]);
    await expect(resolveOrganizationIdFromPairCode("100001")).resolves.toBeNull();
  });

  it("pair answers 503 when the shared pool registry is empty", async () => {
    process.env.ERA_DEPLOYMENT_TOPOLOGY = "SHARED";
    const kit = nodeRequire("@era/satellite-kit") as {
      fetchPoolOrganizationIdsFromOrch: { mockResolvedValue: (ids: string[]) => void };
    };
    kit.fetchPoolOrganizationIdsFromOrch.mockResolvedValue([]);
    try {
      await controller.pair({
        orgCode: "100001",
        pairingCode: "90817263",
        machineFingerprint: "fingerprint-value",
        appVersion: "0.4.7",
      });
      throw new Error("empty registry should have failed");
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(503);
    }
  });
});

describe("LIS v1 shared pool auth source", () => {
  const root = path.join(__dirname, "..");
  const authSrc = fs.readFileSync(path.join(root, "src/domain/lis/lis-connector-auth.service.ts"), "utf8");
  const prismaSrc = fs.readFileSync(path.join(root, "src/lib/prisma.ts"), "utf8");
  const configSrc = fs.readFileSync(path.join(root, "src/domain/lis/lis-connector-config.service.ts"), "utf8");
  const controllerSrc = fs.readFileSync(
    path.join(root, "nest/native/controllers/lis_v1.controller.ts"),
    "utf8",
  );

  it("looks up the connector on the unextended client and only the auth columns", () => {
    expect(authSrc).toMatch(/findLisConnectorByTokenHash/);
    expect(authSrc).not.toMatch(/prisma\.lisConnector\.findFirst/);
    expect(prismaSrc).toMatch(/base\.lisConnector\.findFirst/);
    expect(prismaSrc).not.toMatch(/export\s+(const|let|function)\s+base\b/);
    expect(prismaSrc).not.toMatch(/export\s*\{[^}]*\bbase\b/);
    for (const field of ["id", "organizationId", "status", "hmacRequired", "tokenHash", "statusReason"]) {
      expect(prismaSrc).toContain(`${field}: true`);
    }
  });

  it("pair does not list tenants outside a tenant context", () => {
    const start = configSrc.indexOf("export async function resolveOrganizationIdFromPairCode");
    const end = configSrc.indexOf("\nexport ", start + 10);
    const body = configSrc.slice(start, end === -1 ? undefined : end);
    expect(body).not.toMatch(/findMany/);
    expect(body).toMatch(/listCronOrganizationIds/);
    const prismaAt = body.indexOf("prisma.");
    const tenantAt = body.indexOf("runWithSatelliteTenant");
    expect(tenantAt).toBeGreaterThanOrEqual(0);
    expect(prismaAt).toBeGreaterThan(tenantAt);
  });

  it("controller prisma calls stay inside withLisTenant or runWithSatelliteTenant", () => {
    const names = [...controllerSrc.matchAll(/async (\w+)\(/g)].map((match) => match[1]!);
    expect(names).toEqual(expect.arrayContaining(["pair", "config", "heartbeat", "updateCheck"]));
    for (let i = 0; i < names.length; i += 1) {
      const start = controllerSrc.indexOf(`async ${names[i]}(`);
      const end = i + 1 < names.length ? controllerSrc.indexOf(`async ${names[i + 1]}(`, start + 1) : controllerSrc.length;
      const body = controllerSrc.slice(start, end);
      const prismaAt = body.search(/prisma\./);
      if (names[i] === "pair") {
        expect(prismaAt).toBe(-1);
        expect(body).toMatch(/runWithSatelliteTenant/);
        continue;
      }
      if (prismaAt === -1) {
        expect(body).toMatch(/withLisTenant\s*\(/);
        continue;
      }
      const wrappedAt = body.search(/withLisTenant\s*\(|runWithSatelliteTenant\s*\(/);
      expect(wrappedAt).toBeGreaterThanOrEqual(0);
      expect(prismaAt).toBeGreaterThan(wrappedAt);
    }
  });
});
