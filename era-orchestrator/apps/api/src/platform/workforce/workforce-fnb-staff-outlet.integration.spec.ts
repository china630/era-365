/**
 * Isolated Postgres: backfill + revision range + replace sync semantics (review-258-r2).
 */
import { randomUUID } from "crypto";
import { PrismaClient, CommercialOutletStatus, WorkforceEmploymentStatus } from "@era365/database";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { WorkforceFnbStaffOutletService } from "./workforce-fnb-staff-outlet.service";
import { FnbStaffOutletSyncService } from "../../structure/fnb-staff-outlet-sync.service";

function orchestratorIntegrationDatabaseUrl(): string | undefined {
  return (
    process.env.ORCHESTRATOR_INTEGRATION_DATABASE_URL?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    undefined
  );
}

const integrationDbUrl = orchestratorIntegrationDatabaseUrl();
const describeDb = integrationDbUrl ? describe : describe.skip;

const pool = new Pool({ connectionString: integrationDbUrl });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool as unknown as never) });

describeDb("WorkforceFnbStaffOutletService integration", () => {
  const organizationId = randomUUID();
  let employmentId: string;
  let syncCalls: Array<Record<string, unknown>> = [];

  const sync = {
    pushAssignments: jest.fn(async (payload: Record<string, unknown>) => {
      syncCalls.push(payload);
    }),
  } as unknown as FnbStaffOutletSyncService;

  const svc = new WorkforceFnbStaffOutletService(prisma as never, sync);

  beforeAll(async () => {
    await prisma.organization.create({
      data: {
        id: organizationId,
        name: "FNB SO test",
        publicOrgNumber: Math.floor(100_000 + Math.random() * 800_000),
      },
    });
    const scope = await prisma.workforceScope.create({
      data: { anchorOrganizationId: organizationId, name: "Scope" },
    });
    const unit = await prisma.orgUnit.create({
      data: { workforceScopeId: scope.id, code: "U1", name: "Unit", status: "ACTIVE" },
    });
    const position = await prisma.workforcePosition.create({
      data: { orgUnitId: unit.id, code: "WAITER", name: "Waiter" },
    });
    const employment = await prisma.workforceEmployment.create({
      data: {
        organizationId,
        workforceScopeId: scope.id,
        orgUnitId: unit.id,
        positionId: position.id,
        globalPersonId: randomUUID(),
        status: WorkforceEmploymentStatus.ACTIVE,
        hireDate: new Date("2024-01-01"),
      },
    });
    employmentId = employment.id;
    await prisma.commercialOutlet.createMany({
      data: [
        {
          organizationId,
          satelliteKey: "industry_fnb_pos",
          code: "FNB-XUDMANI",
          name: "Xudmani",
          status: CommercialOutletStatus.ACTIVE,
        },
        {
          organizationId,
          satelliteKey: "industry_fnb_pos",
          code: "FNB-DISKO",
          name: "Disko",
          status: CommercialOutletStatus.ACTIVE,
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma.workforceFnbStaffOutletAccess.deleteMany({ where: { organizationId } });
    await prisma.workforceEmployment.deleteMany({ where: { organizationId } });
    await prisma.commercialOutlet.deleteMany({ where: { organizationId } });
    const scope = await prisma.workforceScope.findFirst({
      where: { anchorOrganizationId: organizationId },
    });
    if (scope) {
      await prisma.workforcePosition.deleteMany({
        where: { orgUnit: { workforceScopeId: scope.id } },
      });
      await prisma.orgUnit.deleteMany({ where: { workforceScopeId: scope.id } });
      await prisma.workforceScope.delete({ where: { id: scope.id } });
    }
    await prisma.organization.deleteMany({ where: { id: organizationId } });
    await prisma.$disconnect();
    await pool.end();
  });

  beforeEach(() => {
    syncCalls = [];
    jest.clearAllMocks();
  });

  it("backfill imports XUDMANI and skips NAFTANI without mapping to DISKO", async () => {
    const result = await svc.backfillFromFnbExport(organizationId, [
      { cpEmploymentId: employmentId, outletCode: "XUDMANI", isPrimary: true },
      { cpEmploymentId: employmentId, outletCode: "NAFTANI", isPrimary: false },
    ]);
    expect(result.upserted).toBe(1);
    expect(result.skipped.some((s) => s.outletCode === "NAFTANI")).toBe(true);
    expect(result.skipped.some((s) => s.outletCode.includes("DISKO"))).toBe(false);
    const rows = await svc.listForEmployment(organizationId, employmentId);
    expect(rows.map((r) => r.code)).toEqual(["XUDMANI"]);
    const maxRev = await prisma.workforceFnbStaffOutletAccess.aggregate({
      where: { organizationId, employmentId },
      _max: { revision: true },
    });
    expect(maxRev._max.revision).toBeLessThanOrEqual(2147483647);
  });

  it("replace pushes desired linked set with registry ops codes", async () => {
    await svc.replaceForEmployment(
      organizationId,
      employmentId,
      { outletCodes: ["XUDMANI"], primaryOutletCode: "XUDMANI" },
      { elevated: true },
    );
    expect(syncCalls.length).toBeGreaterThan(0);
    const last = syncCalls[syncCalls.length - 1]!;
    expect(Array.isArray(last.registryOpsCodes)).toBe(true);
    expect((last.registryOpsCodes as string[]).sort()).toEqual(["DISKO", "XUDMANI"]);
  });
});