/**
 * SHARED tenancy with cleared process bind and two orgs on real Postgres.
 */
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
  };
});

import { clearProcessOrganizationBind } from "../../../../packages/satellite-kit/src/tenancy/organization-bind-runtime";
import { runWithSatelliteTenant } from "../../../../packages/satellite-kit/src/tenancy/satellite-tenant-context";
import {
  resetRuntimeConfigMemoryForTests,
  setRuntimeConfigMemory,
} from "../../../../packages/satellite-kit/src/tenancy/runtime-config-memory";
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

  it("public booking rejects client org not enabled in pool", async () => {
    await expect(
      resolvePublicBookingOrganizationId("cccccccc-cccc-4ccc-8ccc-cccccccccccc", {
        get: () => null,
      }),
    ).rejects.toMatchObject({ status: 403 });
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
});