import { IndustryModuleInactiveError } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { requireHotelModule } from "@/lib/hotel-module-gate";
import {
  HOTEL_MIGRATION_SKU,
  planCheckInEnqueue,
  planCheckOut,
  type EregFunnelStatus,
} from "@/lib/migration/ereg-funnel";

const OPEN: EregFunnelStatus[] = [
  "TO_SEND",
  "SUBMITTED",
  "ACTIVE",
  "REJECTED",
  "NEEDS_TERMINATION",
];

async function skuActive(organizationId: string): Promise<boolean> {
  try {
    await requireHotelModule(HOTEL_MIGRATION_SKU, organizationId);
    return true;
  } catch (err) {
    if (err instanceof IndustryModuleInactiveError) return false;
    throw err;
  }
}

/** After check-in, foreigners enter TO_SEND only when hotel_migration_pro is on. */
export async function enqueueMigrationOnCheckIn(reservationId: string): Promise<number> {
  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    select: {
      id: true,
      organizationId: true,
      guest: { select: { id: true, nationality: true } },
      paxGuests: { select: { guest: { select: { id: true, nationality: true } } } },
    },
  });
  if (!reservation) return 0;
  if (!(await skuActive(reservation.organizationId))) return 0;
  const people = new Map<string, string | null>();
  people.set(reservation.guest.id, reservation.guest.nationality);
  for (const pax of reservation.paxGuests) {
    if (pax.guest) people.set(pax.guest.id, pax.guest.nationality);
  }
  const existing = await prisma.migrationRegistration.findMany({
    where: { guestId: { in: [...people.keys()] }, eregStatus: { in: OPEN } },
    select: { guestId: true, eregStatus: true },
  });
  const openByGuest = new Map<string, EregFunnelStatus>();
  for (const row of existing) {
    if (row.eregStatus) openByGuest.set(row.guestId, row.eregStatus);
  }
  const plan = planCheckInEnqueue({
    skuActive: true,
    guests: [...people.entries()].map(([guestId, nationality]) => ({
      guestId,
      nationality,
      openStatus: openByGuest.get(guestId) ?? null,
    })),
  });
  for (const item of plan) {
    await prisma.migrationRegistration.create({
      data: {
        guestId: item.guestId,
        reservationId: reservation.id,
        eregStatus: "TO_SEND",
        status: "PENDING",
      },
    });
  }
  return plan.length;
}

/** Check-out of a live portal application flags Bitirmək. The SKU must still be on. */
export async function markMigrationNeedsTermination(reservationId: string): Promise<number> {
  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    select: { organizationId: true },
  });
  if (!reservation) return 0;
  if (!(await skuActive(reservation.organizationId))) return 0;
  const rows = await prisma.migrationRegistration.findMany({
    where: { reservationId, eregStatus: { in: ["SUBMITTED", "ACTIVE"] } },
    select: { id: true, eregStatus: true },
  });
  let changed = 0;
  for (const row of rows) {
    const next = planCheckOut(row.eregStatus);
    if (next && next !== row.eregStatus) {
      await prisma.migrationRegistration.update({
        where: { id: row.id },
        data: { eregStatus: next },
      });
      changed += 1;
    }
  }
  return changed;
}
