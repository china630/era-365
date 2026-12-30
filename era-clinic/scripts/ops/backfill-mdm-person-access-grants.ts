/**
 * Dev wrapper — production uses docker cp bundle; see docs/runbooks/mdm-person-access-grant-backfill.md
 */
import { prisma } from "@/lib/prisma";
import { runWithSatelliteTenant } from "@era/satellite-kit";
import {
  applyMdmPersonAccessGrantBackfill,
  initMdmBackfillRuntime,
  planMdmPersonAccessGrantBackfill,
  requireLocalBackfillOrganizationIds,
} from "../../../scripts/ops/mdm-grant-backfill-lib";

const apply = process.argv.includes("--apply");

async function discoverLocalOrganizationIds(): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ organizationId: string }[]>`
    SELECT DISTINCT "organizationId" AS "organizationId"
    FROM "PatientRef"
    WHERE "globalPersonId" IS NOT NULL
  `;
  return rows.map((r) => r.organizationId).filter(Boolean);
}

async function rowsForOrg(organizationId: string) {
  return runWithSatelliteTenant({ organizationId }, async () => {
    const patients = await prisma.patientRef.findMany({
      where: { globalPersonId: { not: null } },
      select: { id: true, organizationId: true, globalPersonId: true },
    });
    return patients
      .filter((p) => p.globalPersonId?.trim())
      .map((p) => ({
        organizationId: p.organizationId,
        globalPersonId: p.globalPersonId!.trim(),
        localRef: `patientRef:${p.id}`,
      }));
  });
}

async function main() {
  const runtime = await initMdmBackfillRuntime();
  const orgs = requireLocalBackfillOrganizationIds(await discoverLocalOrganizationIds());
  let exitCode = 0;
  let totalMissing = 0;
  let totalErrors = 0;
  let totalApplyFailed = 0;

  for (const organizationId of orgs) {
    const rows = await rowsForOrg(organizationId);
    const plan = await planMdmPersonAccessGrantBackfill(rows, runtime);
    totalMissing += plan.missing.length;
    totalErrors += plan.errors.length;
    console.log(
      `[${organizationId}] missing_grant=${plan.missing.length} errors=${plan.errors.length}`,
    );
    if (apply && plan.missing.length) {
      const result = await applyMdmPersonAccessGrantBackfill(plan.missing, runtime);
      totalApplyFailed += result.failed;
    }
  }
  if (totalErrors > 0 || totalApplyFailed > 0) exitCode = 1;
  console.log(`Done dryRun=${!apply} total_missing_grant=${totalMissing}`);
  process.exit(exitCode);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());