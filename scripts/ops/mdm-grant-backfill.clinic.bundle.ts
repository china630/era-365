/**
 * Clinic MDM grant backfill — copy into running container: /app/mdm-person-access-grant-backfill.cjs
 */
import { installBackfillContainerModuleLayout } from "./mdm-grant-backfill-container-modules";
import { PrismaClient } from "@prisma/client";
import {
  beginBackfillProcessGuard,
  backfillBootOptions,
  runManagedSecretsProbe,
} from "./mdm-grant-backfill-cli";
import {
  applyMdmPersonAccessGrantBackfill,
  initMdmBackfillRuntime,
  planMdmPersonAccessGrantBackfill,
  requireLocalBackfillOrganizationIds,
} from "./mdm-grant-backfill-lib";

installBackfillContainerModuleLayout();

const apply = process.argv.includes("--apply");
const verifyComplete = process.argv.includes("--verify-complete");

if (process.argv.includes("--probe-managed-secrets")) {
  void runManagedSecretsProbe()
    .then(() => process.exit(process.exitCode ?? 1))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
} else {
  main()
    .then(() => process.exit(process.exitCode ?? 1))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

async function discoverLocalOrganizationIds(prisma: PrismaClient): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ organizationId: string }[]>`
    SELECT DISTINCT "organizationId" AS "organizationId"
    FROM "PatientRef"
    WHERE "globalPersonId" IS NOT NULL
  `;
  return rows.map((r) => r.organizationId).filter(Boolean);
}

async function rowsForOrg(prisma: PrismaClient, organizationId: string) {
  const patients = await prisma.patientRef.findMany({
    where: { organizationId, globalPersonId: { not: null } },
    select: { id: true, organizationId: true, globalPersonId: true },
  });
  return patients
    .filter((p) => p.globalPersonId?.trim())
    .map((p) => ({
      organizationId: p.organizationId,
      globalPersonId: p.globalPersonId!.trim(),
      localRef: `patientRef:${p.id}`,
    }));
}

async function main() {
  const guard = beginBackfillProcessGuard();
  const prisma = new PrismaClient({ log: ["error"] });
  try {
    const runtime = await initMdmBackfillRuntime(backfillBootOptions());
    const orgs = requireLocalBackfillOrganizationIds(await discoverLocalOrganizationIds(prisma));

    let totalMissing = 0;
    let totalGranted = 0;
    let totalErrors = 0;
    let totalApplyFailed = 0;

    for (const organizationId of orgs) {
      const rows = await rowsForOrg(prisma, organizationId);
      const plan = await planMdmPersonAccessGrantBackfill(rows, runtime);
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
        const result = await applyMdmPersonAccessGrantBackfill(plan.missing, runtime);
        console.log(`[${organizationId}] applied=${result.applied} failed=${result.failed}`);
        totalApplyFailed += result.failed;
      }
    }

    console.log(
      `Done dryRun=${!apply} orgs=${orgs.length} total_missing_grant=${totalMissing} already_granted=${totalGranted} errors=${totalErrors} apply_failed=${totalApplyFailed}`,
    );
    if (totalErrors > 0 || totalApplyFailed > 0) process.exitCode = 1;
    else if (verifyComplete && totalMissing > 0) process.exitCode = 1;
    else process.exitCode = 0;
    if (!apply && totalMissing > 0) {
      console.log("Re-run with --apply after review.");
    }
  } catch (err) {
    process.exitCode = 1;
    throw err;
  } finally {
    await prisma.$disconnect();
    guard.release();
  }
}