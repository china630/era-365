/**
 * Clinic MDM PersonAccessGrant backfill — production bundle entry (node scripts/ops/dist/mdm-person-access-grant-backfill.cjs).
 */
import { PrismaClient } from "@prisma/client";
import {
  applyMdmPersonAccessGrantBackfill,
  planMdmPersonAccessGrantBackfill,
  resolveBackfillOrganizationIds,
} from "./mdm-grant-backfill-lib";

const apply = process.argv.includes("--apply");

function clinicPublicBaseUrl(): string {
  return (
    process.env.ERA_PUBLIC_BASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    ""
  ).replace(/\/$/, "");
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
  const prisma = new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
  let exitCode = 0;
  try {
    const orgs = await resolveBackfillOrganizationIds({
      satelliteKey: "industry_clinic",
      publicBaseUrl: clinicPublicBaseUrl(),
      discoverLocalOrganizationIds: () => discoverLocalOrganizationIds(prisma),
    });

    let totalMissing = 0;
    let totalGranted = 0;
    let totalErrors = 0;
    let totalApplyFailed = 0;

    for (const organizationId of orgs) {
      const rows = await rowsForOrg(prisma, organizationId);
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
  } finally {
    await prisma.$disconnect();
  }
  process.exit(exitCode);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});