/**
 * Idempotently clamp and merge adjacent stay slices per live reservation.
 *
 * Safe to re-run: uses the same `alignReservationStaySlices` path as card save,
 * night audit, and room-plan door repair (no destructive wipe).
 *
 * Usage:
 *   npx tsx scripts/ops/coalesce-adjacent-stay-slices.ts --org=<uuid> [--dry-run]
 */
import { isSentinelOrganizationId, runWithSatelliteTenant } from '@era/satellite-kit';
import { prisma } from '@/lib/prisma';
import { hotelDateKey } from '@/lib/hotel-calendar';
import { alignReservationStaySlices } from '@/lib/services/stay-slice.service';

const dryRun = process.argv.includes('--dry-run');
const orgId = process.argv.find((a) => a.startsWith('--org='))?.slice(6)?.trim() || '';

if (!orgId || isSentinelOrganizationId(orgId)) {
  console.error('Pass --org=<uuid> (real org UUID)');
  process.exit(1);
}

const LIVE = ['OPTION', 'CONFIRMED', 'IN_HOUSE'] as const;

function hasMergeableAdjacent(
  slices: { fromDate: Date; toDate: Date; roomId: string | null; roomTypeId: string; ratePlanId: string }[],
): boolean {
  const sorted = [...slices].sort((a, b) => a.fromDate.getTime() - b.fromDate.getTime());
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const cur = sorted[i]!;
    const next = sorted[i + 1]!;
    if (
      hotelDateKey(cur.toDate) === hotelDateKey(next.fromDate) &&
      cur.roomId === next.roomId &&
      cur.roomTypeId === next.roomTypeId &&
      cur.ratePlanId === next.ratePlanId
    ) {
      return true;
    }
  }
  return false;
}

async function main() {
  const rows = await prisma.reservation.findMany({
    where: { organizationId: orgId, status: { in: [...LIVE] } },
    select: {
      id: true,
      resNo: true,
      staySlices: {
        select: {
          fromDate: true,
          toDate: true,
          roomId: true,
          roomTypeId: true,
          ratePlanId: true,
        },
      },
    },
  });
  const candidates = rows.filter((row) => hasMergeableAdjacent(row.staySlices));
  console.log(
    `org=${orgId} live=${rows.length} mergeable=${candidates.length}${dryRun ? ' (dry-run)' : ''}`,
  );
  for (const row of candidates) {
    console.log(`  ${row.resNo ?? row.id}`);
    if (!dryRun) await alignReservationStaySlices(row.id);
  }
}

runWithSatelliteTenant({ organizationId: orgId }, main)
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
