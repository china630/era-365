/**
 * Backfill MDM PersonAccessGrant for clinic PatientRef rows with globalPersonId
 * but no grant for the owning organizationId.
 *
 * **Run before deploying kit PR #254** on SHARED clinic.
 *
 * Usage (from era-clinic):
 *   npx tsx scripts/ops/backfill-mdm-person-access-grants.ts
 *   npx tsx scripts/ops/backfill-mdm-person-access-grants.ts --apply
 */
import {
  applyMdmPersonAccessGrantBackfill,
  listCronOrganizationIds,
  planMdmPersonAccessGrantBackfill,
  runWithSatelliteTenant,
} from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";

const apply = process.argv.includes("--apply");

async function fetchClinicPoolOrganizationIds(): Promise<string[]> {
  const rows = await prisma.patientRef.findMany({
    where: { globalPersonId: { not: null } },
    distinct: ["organizationId"],
    select: { organizationId: true },
  });
  return rows.map((r) => r.organizationId).filter(Boolean);
}

async function rowsForOrg(organizationId: string) {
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
  const orgs = await listCronOrganizationIds(fetchClinicPoolOrganizationIds);

  let totalMissing = 0;
  for (const organizationId of orgs) {
    const plan = await runWithSatelliteTenant({ organizationId }, async () => {
      const rows = await rowsForOrg(organizationId);
      return planMdmPersonAccessGrantBackfill(rows);
    });
    totalMissing += plan.missing.length;
    console.log(
      `[${organizationId}] linked=${plan.alreadyGranted + plan.missing.length} missing_grant=${plan.missing.length}`,
    );
    if (apply && plan.missing.length) {
      const result = await runWithSatelliteTenant({ organizationId }, async () =>
        applyMdmPersonAccessGrantBackfill(plan.missing),
      );
      console.log(`[${organizationId}] applied=${result.applied} failed=${result.failed}`);
    }
  }
  console.log(`Done dryRun=${!apply} orgs=${orgs.length} total_missing_grant=${totalMissing}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});