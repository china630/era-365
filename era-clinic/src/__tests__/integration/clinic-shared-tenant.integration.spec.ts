/**
 * SHARED tenancy with cleared process bind and two orgs on real Postgres.
 */
import { HttpException } from "@nestjs/common";

type MockHttpRequest = {
  originalUrl?: string;
  url?: string;
  method?: string;
  headers?: { get: (name: string) => string | null };
  body?: unknown;
  get?: (name: string) => string | undefined;
};

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

jest.mock("@/lib/cron-organization-ids", () => ({
  fetchClinicPoolOrganizationIds: jest.fn(async () => [ORG_A, ORG_B]),
}));

jest.mock("@era/satellite-kit", () => {
  const actual = jest.requireActual("@era/satellite-kit");
  return {
    ...actual,
    listCronOrganizationIds: jest.fn(async (fetch: () => Promise<string[]>) => fetch()),
    verifyGuestQrToken: jest.fn(async () => null),
    verifyGuestIdentityToken: jest.fn(() => null),
    requireSatelliteModule: jest.fn(async () => undefined),
  };
});

import { clearProcessOrganizationBind } from "../../../../packages/satellite-kit/src/tenancy/organization-bind-runtime";
import { runWithSatelliteTenant } from "../../../../packages/satellite-kit/src/tenancy/satellite-tenant-context";
import {
  resetRuntimeConfigMemoryForTests,
  setRuntimeConfigMemory,
} from "../../../../packages/satellite-kit/src/tenancy/runtime-config-memory";
import { defaultGuestIdentityExpiresAt } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import {
  getProcedureLoadMatrix,
  invalidateProcedureLoadCache,
} from "@/domain/planning/procedure-load.service";
import {
  clearClinicPoolCacheForTests,
  seedClinicPoolCacheForTests,
} from "@/lib/clinic-pool-tenant";
import { resolveProcedureValidateOrganizationId } from "@/lib/procedure-validate-org";
import { resolvePublicBookingOrganizationId } from "@/lib/public-booking-org";
import { resolveOrganizationIdFromPairCode } from "@/domain/lis/lis-connector-config.service";
import { InternalV1ProcedureValidateController } from "../../../nest/native/controllers/internal_v1_procedure-validate.controller";
import { BookingAvailabilityController } from "../../../nest/native/controllers/booking_availability.controller";
import { PortalSessionController } from "../../../nest/native/controllers/portal_session.controller";
import { AdminAuditController } from "../../../nest/native/controllers/admin_audit.controller";
const POOL_BOTH = [ORG_A, ORG_B];

async function ensureTenant(organizationId: string, code: string) {
  await runWithSatelliteTenant({ organizationId }, async () => {
    await prisma.tenant.upsert({
      where: { organizationId_code: { organizationId, code } },
      create: {
        organizationId,
        code,
        name: `Tenant ${code}`,
        laneGateJson: "{}",
        closedWeekdays: [],
      },
      update: {},
    });
  });
}

function mockReq(path: string, init: Partial<MockHttpRequest> = {}): MockHttpRequest {
  const headerMap = new Map(
    Object.entries(init.headers ?? {}).map(([k, v]) => [k.toLowerCase(), String(v)]),
  );
  const readHeader = (name: string): string | undefined => headerMap.get(name.toLowerCase());
  return {
    originalUrl: path,
    url: path,
    method: init.method ?? "GET",
    body: init.body,
    headers: { get: (name: string) => readHeader(name) ?? null },
    get: (name: string) => readHeader(name),
    ...init,
  };
}

describe("clinic SHARED tenant integration", () => {
  beforeAll(async () => {
    resetRuntimeConfigMemoryForTests();
    setRuntimeConfigMemory({ deploymentTopology: "SHARED" });
    clearProcessOrganizationBind();
    await ensureTenant(ORG_A, "shared-a");
    await ensureTenant(ORG_B, "shared-b");
  });

  afterAll(() => {
    resetRuntimeConfigMemoryForTests();
  });

  beforeEach(() => {
    invalidateProcedureLoadCache();
    clearProcessOrganizationBind();
    clearClinicPoolCacheForTests();
    const { fetchClinicPoolOrganizationIds } = jest.requireMock("@/lib/cron-organization-ids");
    fetchClinicPoolOrganizationIds.mockReset();
    fetchClinicPoolOrganizationIds.mockResolvedValue([...POOL_BOTH]);
  });

  it("isolates procedure-load cache per organization", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const scheduledAt = new Date(`${today}T10:00:00+04:00`);
    await runWithSatelliteTenant({ organizationId: ORG_A }, async () => {
      const patient = await prisma.patientRef.create({
        data: {
          organizationId: ORG_A,
          refCode: `pa-${Date.now()}`,
          fullName: "A",
        },
      });
      await prisma.procedureOrder.create({
        data: {
          organizationId: ORG_A,
          procedureCode: "PROC-A",
          procedureName: "Proc A",
          status: "PROPOSED",
          inPackage: true,
          scheduledAt,
          patientRefId: patient.id,
        },
      });
    });

    const matrixA = await runWithSatelliteTenant({ organizationId: ORG_A }, async () =>
      getProcedureLoadMatrix({ bypassCache: true, topN: 5, locale: "az" }),
    );
    await runWithSatelliteTenant({ organizationId: ORG_A }, async () =>
      getProcedureLoadMatrix({ topN: 5, locale: "az" }),
    );
    const matrixB = await runWithSatelliteTenant({ organizationId: ORG_B }, async () =>
      getProcedureLoadMatrix({ topN: 5, locale: "az" }),
    );

    expect(matrixA.rows.some((r) => r.procedureCode === "PROC-A")).toBe(true);
    expect(matrixB.rows.some((r) => r.procedureCode === "PROC-A")).toBe(false);
    const cachedA = await runWithSatelliteTenant({ organizationId: ORG_A }, async () =>
      getProcedureLoadMatrix({ topN: 5, locale: "az" }),
    );
    expect(cachedA).toBe(matrixA);
    expect(matrixB).not.toBe(matrixA);
  });

  it("procedure-validate: legacy call without org uses sole pool member", async () => {
    const { fetchClinicPoolOrganizationIds } = jest.requireMock("@/lib/cron-organization-ids");
    fetchClinicPoolOrganizationIds.mockResolvedValue([ORG_A]);
    clearClinicPoolCacheForTests();
    const id = await resolveProcedureValidateOrganizationId(undefined, null);
    expect(id).toBe(ORG_A);
  });

  it("procedure-validate: multi-org pool fails closed without org", async () => {
    await expect(resolveProcedureValidateOrganizationId(undefined, null)).rejects.toMatchObject({
      status: 400,
    });
  });

  it("procedure-validate: internal route with explicit org and service token", async () => {
    const prior = process.env.CLINIC_INTERNAL_SERVICE_TOKEN;
    process.env.CLINIC_INTERNAL_SERVICE_TOKEN = "test-internal-token";
    const ctrl = new InternalV1ProcedureValidateController();
    const body = {
      organizationId: ORG_A,
      procedureCode: "GP-INT",
      startAt: new Date().toISOString(),
      endAt: new Date(Date.now() + 3600_000).toISOString(),
      existing: [],
    };
    const result = await ctrl.post_0(
      mockReq("/api/internal/v1/procedure-validate", {
        method: "POST",
        headers: { authorization: "Bearer test-internal-token" },
        body,
      }),
    );
    expect(result).toMatchObject({ ok: true, violations: [] });
    if (prior === undefined) delete process.env.CLINIC_INTERNAL_SERVICE_TOKEN;
    else process.env.CLINIC_INTERNAL_SERVICE_TOKEN = prior;
  });

  it("public booking resolves tenant without query org when pool has one member", async () => {
    const { fetchClinicPoolOrganizationIds } = jest.requireMock("@/lib/cron-organization-ids");
    fetchClinicPoolOrganizationIds.mockResolvedValue([ORG_A]);
    clearClinicPoolCacheForTests();
    const prior = process.env.CLINIC_PUBLIC_BOOKING_ENABLED;
    process.env.CLINIC_PUBLIC_BOOKING_ENABLED = "true";
    const ctrl = new BookingAvailabilityController();
    const out = await ctrl.get_0(mockReq("/api/booking/availability?practitionerCode=GP-01"));
    expect(out).toMatchObject({ slots: expect.any(Array) });
    if (prior === undefined) delete process.env.CLINIC_PUBLIC_BOOKING_ENABLED;
    else process.env.CLINIC_PUBLIC_BOOKING_ENABLED = prior;
  });

  it("public booking rejects client org not enabled in pool", async () => {
    await expect(
      resolvePublicBookingOrganizationId("cccccccc-cccc-4ccc-8ccc-cccccccccccc", {
        get: () => null,
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("guest portal resolves patient via pool with legacy identity token", async () => {
    const globalPersonId = `gp-${Date.now()}`;
    await runWithSatelliteTenant({ organizationId: ORG_A }, async () => {
      await prisma.patientRef.create({
        data: {
          organizationId: ORG_A,
          refCode: `pr-${Date.now()}`,
          fullName: "Portal Guest",
          globalPersonId,
        },
      });
    });
    const expiresAt = defaultGuestIdentityExpiresAt(3600);
    const kit = jest.requireMock("@era/satellite-kit") as {
      verifyGuestIdentityToken: jest.Mock;
    };
    kit.verifyGuestIdentityToken.mockReturnValueOnce({ globalPersonId, expiresAt });
    const ctrl = new PortalSessionController();
    const legacyToken = "legacy-guest-token-integration-fixture";
    const session = await ctrl.get_0(
      mockReq(`/api/portal/session?token=${encodeURIComponent(legacyToken)}`),
    );
    expect(session.patientName).toBe("Portal Guest");
    expect(session.globalPersonId).toBe(globalPersonId);
  });

  it("LIS pairing resolves organization from uuid suffix across pool", async () => {
    const suffix = ORG_A.slice(-8);
    const resolved = await resolveOrganizationIdFromPairCode(suffix);
    expect(resolved).toBe(ORG_A);
  });

  it("pool cache survives transient orch failure for portal lookups", async () => {
    seedClinicPoolCacheForTests(POOL_BOTH);
    const { fetchClinicPoolOrganizationIds } = jest.requireMock("@/lib/cron-organization-ids");
    fetchClinicPoolOrganizationIds.mockRejectedValueOnce(new Error("orch unavailable"));
    const id = await resolveProcedureValidateOrganizationId(ORG_A, null);
    expect(id).toBe(ORG_A);
  });

  it("staff admin route returns 401 without session", async () => {
    const ctrl = new AdminAuditController();
    await expect(ctrl.get_0(mockReq("/api/admin/audit"))).rejects.toBeInstanceOf(HttpException);
    await expect(ctrl.get_0(mockReq("/api/admin/audit"))).rejects.toMatchObject({ status: 401 });
  });
});