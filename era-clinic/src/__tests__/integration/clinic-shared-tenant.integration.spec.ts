/**
 * SHARED tenancy with cleared process bind and two orgs on real Postgres.
 */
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
const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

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

});