/**
 * Dev / CI wrapper — production containers use the baked bundle:
 *   node scripts/ops/dist/mdm-person-access-grant-backfill.cjs [--apply]
 */
import { prisma } from "@/lib/prisma";
import { fetchClinicPoolOrganizationIds } from "@/lib/cron-organization-ids";
import {
  applyMdmPersonAccessGrantBackfill,
  planMdmPersonAccessGrantBackfill,
} from "../../../scripts/ops/mdm-grant-backfill-lib";
import { runWithSatelliteTenant } from "@era/satellite-kit";

const apply = process.argv.includes("--apply");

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
  const orgs = await fetchClinicPoolOrganizationIds();
  let exitCode = 0;
  let totalMissing = 0;
  let totalGranted = 0;
  let totalErrors = 0;
  let totalApplyFailed = 0;

  for (const organizationId of orgs) {
    const rows = await rowsForOrg(organizationId);
    const plan = await planMdmPersonAccessGrantBackfill(rows);
    totalGranted += plan.alreadyGranted;
    totalMissing += plan.missing.length;
    totalErrors += plan.errors.length;
    console.log(
      `[${organizationId}] linked=${plan.alreadyGranted + plan.missing.length} granted=${plan.alreadyGranted} missing_grant=${plan.missing.length} skipped=${plan.skippedInvalid} errors=${plan.errors.length}`,
    );
    if (plan.errors.length) {
      console.warn(`[${organizationId}] sample error:`, plan.errors[0]?.message);
    }
    if (apply && plan.missing.length) {
      const result = await applyMdmPersonAccessGrantBackfill(plan.missing);
      console.log(`[${organizationId}] applied=${result.applied} failed=${result.failed}`);
      totalApplyFailed += result.failed;
    }
  }

  console.log(
    `Done dryRun=${!apply} orgs=${orgs.length} total_missing_grant=${totalMissing} already_granted=${totalGranted} errors=${totalErrors} apply_failed=${totalApplyFailed}`,
  );
  if (totalErrors > 0 || totalApplyFailed > 0) exitCode = 1;
  if (!apply && totalMissing > 0) {
    console.log("Re-run with --apply to upsert PersonAccessGrant rows via orchestrator MDM.");
  }
  process.exit(exitCode);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());