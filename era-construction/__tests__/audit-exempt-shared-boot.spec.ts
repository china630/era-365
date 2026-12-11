/**
 * SHARED Nest boot: empty ERA_SATELLITE_ORGANIZATION_ID must not crash startup.
 * The tenant-scoped client throws SATELLITE_ORG_UNBOUND; the cache lists every org
 * through a plain PrismaClient, and main.ts still listens if that query fails.
 */
import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";

jest.mock("@prisma/client", () => {
  const findMany = jest.fn();
  const $disconnect = jest.fn();
  const PrismaClient = jest.fn().mockImplementation(() => ({
    tenant: { findMany },
    $disconnect,
  }));
  return { PrismaClient, __unscoped: { findMany, $disconnect } };
});

jest.mock("@/lib/prisma", () => {
  const findMany = jest.fn(async () => {
    const err = new Error("Satellite organizationId is not bound");
    (err as Error & { code: string }).code = "SATELLITE_ORG_UNBOUND";
    throw err;
  });
  return { prisma: { tenant: { findMany } }, __scopedFindMany: findMany };
});

jest.mock("@era/satellite-kit", () => ({
  DEFAULT_MUTATION_AUDIT_EXEMPT_PREFIXES: ["/api/health"],
  setOrgAuditExemptPrefixes: jest.fn(),
  expressCookieReader: jest.fn(),
  expressHeaderReader: jest.fn(),
  readSatelliteStaffSession: jest.fn(),
  runWithSatelliteTenant: jest.fn((_ctx: unknown, fn: () => unknown) => fn()),
  authCookieName: "era",
  requireSatelliteModule: jest.fn(),
  IndustryModuleInactiveError: class IndustryModuleInactiveError extends Error {},
}));

jest.mock("@era/satellite-kit/billing/gate", () => ({
  isSatelliteBillingBlockedError: () => false,
}));

import { PrismaClient } from "@prisma/client";
import { setOrgAuditExemptPrefixes } from "@era/satellite-kit";
import { loadConstructionAuditExemptCache } from "../nest/native/controllers/audit-exempt.controller";

const unscoped = (
  PrismaClient as unknown as {
    __unscoped?: { findMany: jest.Mock; $disconnect: jest.Mock };
  }
).__unscoped ??
  (
    jest.requireMock("@prisma/client") as {
      __unscoped: { findMany: jest.Mock; $disconnect: jest.Mock };
    }
  ).__unscoped;

const scopedFindMany = (
  jest.requireMock("@/lib/prisma") as { __scopedFindMany: jest.Mock }
).__scopedFindMany;

describe("loadConstructionAuditExemptCache SHARED boot", () => {
  beforeEach(() => {
    unscoped.findMany.mockReset();
    unscoped.$disconnect.mockReset();
    unscoped.$disconnect.mockResolvedValue(undefined);
    scopedFindMany.mockClear();
    (setOrgAuditExemptPrefixes as unknown as jest.Mock).mockClear();
    (PrismaClient as unknown as jest.Mock).mockClear();
  });

  it("lists every org through an unscoped client when the process bind is empty", async () => {
    unscoped.findMany.mockResolvedValue([
      { organizationId: "org-a", auditExemptPrefixes: ["/api/health"] },
      { organizationId: "org-b", auditExemptPrefixes: null },
    ]);

    await loadConstructionAuditExemptCache();

    expect(PrismaClient).toHaveBeenCalledTimes(1);
    expect(scopedFindMany).not.toHaveBeenCalled();
    expect(unscoped.findMany).toHaveBeenCalledWith({
      select: { organizationId: true, auditExemptPrefixes: true },
    });
    expect(setOrgAuditExemptPrefixes).toHaveBeenNthCalledWith(1, "org-a", ["/api/health"]);
    expect(setOrgAuditExemptPrefixes).toHaveBeenNthCalledWith(2, "org-b", null);
    expect(unscoped.$disconnect).toHaveBeenCalledTimes(1);
  });

  it("disconnects and rethrows when the unscoped query fails", async () => {
    unscoped.findMany.mockRejectedValue(new Error("db down"));

    await expect(loadConstructionAuditExemptCache()).rejects.toThrow("db down");
    expect(scopedFindMany).not.toHaveBeenCalled();
    expect(setOrgAuditExemptPrefixes).not.toHaveBeenCalled();
    expect(unscoped.$disconnect).toHaveBeenCalledTimes(1);
  });

  it("nest main skips a failed cache load and still reaches listen", () => {
    const src = fs.readFileSync(path.join(__dirname, "../nest/main.ts"), "utf8");
    expect(src).toMatch(
      /try\s*\{[\s\S]*?await loadConstructionAuditExemptCache\(\);[\s\S]*?\}\s*catch\s*\([^)]*\)\s*\{[\s\S]*?\[construction\] audit-exempt cache skipped/,
    );
    const loadAt = src.indexOf("await loadConstructionAuditExemptCache()");
    const listenAt = src.indexOf("await app.listen");
    expect(loadAt).toBeGreaterThan(-1);
    expect(listenAt).toBeGreaterThan(loadAt);
  });
});
