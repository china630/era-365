/**
 * Backfill MDM PersonAccessGrant for hotel guests that already have globalPersonId
 * but lack a grant for the guest's organizationId (ops-profile accessDenied).
 *
 * **Run before deploying kit PR #254** (request-scoped MDM org) on SHARED hotel.
 * Dry-run by default; pass --apply to upsert grants (idempotent).
 *
 * Usage (from era-hotel-pms):
 *   npx tsx scripts/ops/backfill-mdm-person-access-grants.ts
 *   npx tsx scripts/ops/backfill-mdm-person-access-grants.ts --apply
 */
import {
  applyMdmPersonAccessGrantBackfill,
  listCronOrganizationIds,
  planMdmPersonAccessGrantBackfill,
  runWithSatelliteTenant,
} from "@era/satellite-kit";
import { fetchHotelPoolOrganizationIds } from "@/lib/cron-organization-ids";
import { prisma } from "@/lib/prisma";

const apply = process.argv.includes("--apply");

async function rowsForOrg(organizationId: string) {
  const guests = await prisma.guest.findMany({
    where: { organizationId, globalPersonId: { not: null } },
    select: { id: true, organizationId: true, globalPersonId: true },
  });
  return guests
    .filter((g) => g.globalPersonId?.trim())
    .map((g) => ({
      organizationId: g.organizationId,
      globalPersonId: g.globalPersonId!.trim(),
      localRef: `guest:${g.id}`,
    }));
}

async function auditOrg(organizationId: string) {
  return runWithSatelliteTenant({ organizationId }, async () => {
    const rows = await rowsForOrg(organizationId);
    return planMdmPersonAccessGrantBackfill(rows);
  });
}

async function main() {
  const orgs = await listCronOrganizationIds(fetchHotelPoolOrganizationIds);

  let totalMissing = 0;
  let totalGranted = 0;

  for (const organizationId of orgs) {
    const plan = await auditOrg(organizationId);
    totalGranted += plan.alreadyGranted;
    totalMissing += plan.missing.length;
    console.log(
      `[${organizationId}] linked=${plan.alreadyGranted + plan.missing.length} granted=${plan.alreadyGranted} missing_grant=${plan.missing.length} skipped=${plan.skippedInvalid} errors=${plan.errors.length}`,
    );
    if (plan.errors.length) {
      console.warn(`[${organizationId}] sample error:`, plan.errors[0]?.message);
    }
    if (apply && plan.missing.length) {
      const result = await runWithSatelliteTenant({ organizationId }, async () =>
        applyMdmPersonAccessGrantBackfill(plan.missing),
      );
      console.log(`[${organizationId}] applied=${result.applied} failed=${result.failed}`);
    }
  }

  console.log(
    `Done dryRun=${!apply} orgs=${orgs.length} total_missing_grant=${totalMissing} already_granted=${totalGranted}`,
  );
  if (!apply && totalMissing > 0) {
    console.log("Re-run with --apply to upsert PersonAccessGrant rows via orchestrator MDM.");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});