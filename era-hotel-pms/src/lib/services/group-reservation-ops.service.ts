import type { Prisma } from '@prisma/client';
import { hotelDateKey } from '@/lib/hotel-calendar';
import { prisma } from '@/lib/prisma';
import {
  planGroupDateChange,
  GROUP_DATE_SKIP,
  type GroupDateRoomPlan,
  type GroupDateSkipReason,
  type GroupDateStay,
} from '@/lib/group-date-plan';
import type { ReservationAuditActor } from '@/lib/reservation-audit';

const CLOSED = new Set(['CHECKED_OUT', 'CANCELLED', 'NO_SHOW']);

export type GroupRoomResult = {
  reservationId: string;
  roomNumber: string | null;
  guestName: string | null;
  status: string;
  reason?: GroupDateSkipReason | 'COMPANY_FOLIO_HAS_LINES' | 'AGENCY_FOLIO_HAS_LINES' | 'CLOSED';
  detail?: string;
  checkIn?: string;
  checkOut?: string;
  nights?: number;
  checkInKept?: boolean;
};

export type GroupBulkResult = {
  groupId: string;
  updated: GroupRoomResult[];
  skipped: GroupRoomResult[];
  /** Rooms left out because the desk checked only some of the group. */
  notSelected: number;
};

type StayRow = {
  id: string;
  status: string;
  checkInDate: Date;
  checkOutDate: Date;
  roomId: string | null;
  roomTypeId: string;
  shareEligible: boolean;
  shareGender: string | null;
  adults: number;
  agencyId: string | null;
  companyId: string | null;
  booker: string | null;
  bookerGuestId: string | null;
  guest: { fullName: string; sex: string | null };
  room: { roomNumber: string } | null;
};

function toPlanStay(stay: StayRow): GroupDateStay {
  return {
    id: stay.id,
    status: stay.status,
    checkInDate: stay.checkInDate,
    checkOutDate: stay.checkOutDate,
    roomNumber: stay.room?.roomNumber ?? null,
    guestName: stay.guest.fullName,
    roomId: stay.roomId,
    roomTypeId: stay.roomTypeId,
  };
}

function resultFromPlan(plan: GroupDateRoomPlan, extra?: Partial<GroupRoomResult>): GroupRoomResult {
  return {
    reservationId: plan.reservationId,
    roomNumber: plan.roomNumber,
    guestName: plan.guestName,
    status: plan.status,
    reason: plan.reason,
    checkIn: plan.checkIn,
    checkOut: plan.checkOut,
    nights: plan.nights,
    checkInKept: plan.checkInKept,
    ...extra,
  };
}

async function loadGroup(groupId: string) {
  const group = await prisma.reservationGroup.findUnique({
    where: { id: groupId },
    include: {
      reservations: {
        orderBy: { checkInDate: 'asc' },
        include: {
          guest: { select: { fullName: true, sex: true } },
          room: { select: { roomNumber: true } },
        },
      },
    },
  });
  if (!group) throw new Error('GROUP_NOT_FOUND');
  return group;
}

async function availabilityBlock(
  stay: StayRow,
  plan: GroupDateRoomPlan,
): Promise<string | null> {
  if (plan.action !== 'update' || !plan.checkIn || !plan.checkOut || !plan.nextCheckIn || !plan.nextCheckOut) {
    return null;
  }
  const { assertShareInventory, assertRoomShareAssignable, reservationIsOta } = await import(
    '@/lib/services/share-assignment.service'
  );
  const { doorClashWindow } = await import('@/lib/hotel-calendar');
  const currentIn = hotelDateKey(stay.checkInDate);
  const currentOut = hotelDateKey(stay.checkOutDate);
  const grows = plan.checkIn < currentIn || plan.checkOut > currentOut;
  const candidate = {
    id: stay.id,
    shareEligible: stay.shareEligible,
    shareGender: stay.shareGender,
    adults: stay.adults,
    roomId: stay.roomId,
    isOta: await reservationIsOta(stay.id),
    guestGender: stay.guest.sex,
  };
  try {
    if (grows) {
      const quota = doorClashWindow(stay.status, plan.nextCheckIn, plan.nextCheckOut);
      if (quota) {
        await assertShareInventory(stay.roomTypeId, quota.from, quota.to, candidate);
      }
    }
    if (stay.roomId) {
      const clash = doorClashWindow(stay.status, plan.nextCheckIn, plan.nextCheckOut);
      if (clash) {
        await assertRoomShareAssignable({
          roomId: stay.roomId,
          checkIn: clash.from,
          checkOut: clash.to,
          excludeReservationId: stay.id,
          candidate,
        });
      }
    }
  } catch (err) {
    return err instanceof Error ? err.message : 'AVAILABILITY';
  }
  return null;
}

async function classifyDates(
  stays: StayRow[],
  input: { checkInDate?: Date | null; checkOutDate?: Date | null },
): Promise<{ updates: Array<{ stay: StayRow; plan: GroupDateRoomPlan }>; skipped: GroupRoomResult[] }> {
  const plans = planGroupDateChange(stays.map(toPlanStay), input);
  const updates: Array<{ stay: StayRow; plan: GroupDateRoomPlan }> = [];
  const skipped: GroupRoomResult[] = [];
  for (let i = 0; i < stays.length; i += 1) {
    const stay = stays[i]!;
    const plan = plans[i]!;
    if (plan.action === 'skip') {
      if (plan.reason !== GROUP_DATE_SKIP.UNCHANGED) skipped.push(resultFromPlan(plan));
      continue;
    }
    const block = await availabilityBlock(stay, plan);
    if (block) {
      skipped.push(resultFromPlan(plan, { reason: GROUP_DATE_SKIP.AVAILABILITY, detail: block }));
      continue;
    }
    updates.push({ stay, plan });
  }
  return { updates, skipped };
}

function summary(
  groupId: string,
  updated: GroupRoomResult[],
  skipped: GroupRoomResult[],
  notSelected = 0,
): GroupBulkResult {
  return { groupId, updated, skipped, notSelected };
}

function targetedStays(stays: StayRow[], reservationIds?: string[] | null): { stays: StayRow[]; notSelected: number } {
  if (!reservationIds) return { stays, notSelected: 0 };
  if (reservationIds.length === 0) throw new Error('NOTHING_SELECTED');
  const want = new Set(reservationIds);
  const picked = stays.filter((stay) => want.has(stay.id));
  if (picked.length === 0) throw new Error('NOTHING_SELECTED');
  return { stays: picked, notSelected: stays.length - picked.length };
}

export async function previewGroupDates(
  groupId: string,
  input: { checkInDate?: Date | null; checkOutDate?: Date | null; reservationIds?: string[] | null },
): Promise<GroupBulkResult> {
  if (!input.checkInDate && !input.checkOutDate) throw new Error('DATE_REQUIRED');
  const group = await loadGroup(groupId);
  const picked = targetedStays(group.reservations, input.reservationIds);
  const { updates, skipped } = await classifyDates(picked.stays, input);
  return summary(
    groupId,
    updates.map(({ plan }) => resultFromPlan(plan)),
    skipped,
    picked.notSelected,
  );
}

export async function applyGroupDates(
  groupId: string,
  input: { checkInDate?: Date | null; checkOutDate?: Date | null; reservationIds?: string[] | null },
  audit?: ReservationAuditActor,
): Promise<GroupBulkResult> {
  if (!input.checkInDate && !input.checkOutDate) throw new Error('DATE_REQUIRED');
  const group = await loadGroup(groupId);
  const picked = targetedStays(group.reservations, input.reservationIds);
  const { updates, skipped } = await classifyDates(picked.stays, input);
  const { patchReservationFull } = await import('@/lib/services/reservation-full.service');
  const updated: GroupRoomResult[] = [];
  let appliedIn: Date | null = null;
  let appliedOut: Date | null = null;
  for (const { plan } of updates) {
    try {
      await patchReservationFull(plan.reservationId, {
        ...(plan.checkInKept ? {} : { checkInDate: plan.nextCheckIn }),
        checkOutDate: plan.nextCheckOut,
        ...(audit ? { audit } : {}),
      });
      updated.push(resultFromPlan(plan));
      if (!plan.checkInKept && plan.nextCheckIn) appliedIn = plan.nextCheckIn;
      if (plan.nextCheckOut) appliedOut = plan.nextCheckOut;
    } catch (err) {
      skipped.push(
        resultFromPlan(plan, {
          reason: GROUP_DATE_SKIP.FAILED,
          detail: err instanceof Error ? err.message : 'FAILED',
        }),
      );
    }
  }
  if (appliedIn || appliedOut) {
    await prisma.reservationGroup.update({
      where: { id: groupId },
      data: {
        ...(appliedIn ? { checkInDate: appliedIn } : {}),
        ...(appliedOut ? { checkOutDate: appliedOut } : {}),
      },
    });
  }
  return summary(groupId, updated, skipped, picked.notSelected);
}

export async function cancelGroupReservations(
  groupId: string,
  reason: string | null | undefined,
  audit?: ReservationAuditActor,
  reservationIds?: string[] | null,
): Promise<GroupBulkResult> {
  const cancelReason = reason?.trim() ?? '';
  if (!cancelReason) throw new Error('CANCEL_REASON_REQUIRED');
  const group = await loadGroup(groupId);
  const picked = targetedStays(group.reservations, reservationIds);
  const { cancelReservation } = await import('@/lib/services/reservation.service');
  const updated: GroupRoomResult[] = [];
  const skipped: GroupRoomResult[] = [];
  for (const stay of picked.stays) {
    const row: GroupRoomResult = {
      reservationId: stay.id,
      roomNumber: stay.room?.roomNumber ?? null,
      guestName: stay.guest.fullName,
      status: stay.status,
    };
    if (CLOSED.has(stay.status)) {
      skipped.push({ ...row, reason: 'CLOSED' });
      continue;
    }
    try {
      await cancelReservation(stay.id, false, cancelReason, audit);
      updated.push(row);
    } catch (err) {
      skipped.push({
        ...row,
        reason: GROUP_DATE_SKIP.FAILED,
        detail: err instanceof Error ? err.message : 'FAILED',
      });
    }
  }
  return summary(groupId, updated, skipped, picked.notSelected);
}

async function folioBlocksPartyChange(
  reservationId: string,
  type: 'COMPANY' | 'AGENCY',
): Promise<boolean> {
  const folio = await prisma.folio.findFirst({
    where: { reservationId, type },
    include: {
      charges: { select: { id: true } },
      payments: { select: { id: true, voidedAt: true } },
    },
  });
  return (
    (folio?.charges.length ?? 0) > 0 ||
    (folio?.payments.some((row) => !row.voidedAt) ?? false)
  );
}

export async function updateGroupSharedMetadata(
  groupId: string,
  input: {
    name?: string | null;
    notes?: string | null;
    agencyId?: string | null;
    companyId?: string | null;
    bookerGuestId?: string | null;
    booker?: string | null;
  },
): Promise<GroupBulkResult & { group: { id: string; code: string; name: string | null; notes: string | null } }> {
  if (input.name !== undefined && !input.name?.trim()) throw new Error('BOOKING_NAME_REQUIRED');
  const group = await loadGroup(groupId);
  let bookerName = input.booker === undefined ? undefined : input.booker?.trim() || null;
  if (input.bookerGuestId) {
    const guest = await prisma.guest.findUnique({
      where: { id: input.bookerGuestId },
      select: { id: true, fullName: true },
    });
    if (!guest) throw new Error('GUEST_NOT_FOUND');
    if (bookerName === undefined) bookerName = guest.fullName;
  }

  const updated: GroupRoomResult[] = [];
  const skipped: GroupRoomResult[] = [];
  const stayWrites: Array<{ id: string; data: Prisma.ReservationUpdateInput; row: GroupRoomResult }> = [];

  for (const stay of group.reservations) {
    const row: GroupRoomResult = {
      reservationId: stay.id,
      roomNumber: stay.room?.roomNumber ?? null,
      guestName: stay.guest.fullName,
      status: stay.status,
    };
    if (CLOSED.has(stay.status)) {
      skipped.push({ ...row, reason: 'CLOSED' });
      continue;
    }
    const data: Prisma.ReservationUpdateInput = {};
    if (input.agencyId !== undefined && input.agencyId !== stay.agencyId) {
      if (stay.agencyId && (await folioBlocksPartyChange(stay.id, 'AGENCY'))) {
        skipped.push({ ...row, reason: 'AGENCY_FOLIO_HAS_LINES' });
        continue;
      }
      data.agency = input.agencyId ? { connect: { id: input.agencyId } } : { disconnect: true };
    }
    if (input.companyId !== undefined && input.companyId !== stay.companyId) {
      if (stay.companyId && (await folioBlocksPartyChange(stay.id, 'COMPANY'))) {
        skipped.push({ ...row, reason: 'COMPANY_FOLIO_HAS_LINES' });
        continue;
      }
      data.company = input.companyId ? { connect: { id: input.companyId } } : { disconnect: true };
    }
    if (input.bookerGuestId !== undefined) {
      data.bookerGuest = input.bookerGuestId
        ? { connect: { id: input.bookerGuestId } }
        : { disconnect: true };
    }
    if (bookerName !== undefined) data.booker = bookerName;
    stayWrites.push({ id: stay.id, data, row });
  }

  const saved = await prisma.$transaction(async (tx) => {
    const next = await tx.reservationGroup.update({
      where: { id: groupId },
      data: {
        name: typeof input.name === 'string' ? input.name.trim() : undefined,
        notes: input.notes === undefined ? undefined : input.notes,
        agencyId: input.agencyId === undefined ? undefined : input.agencyId,
      },
      select: { id: true, code: true, name: true, notes: true },
    });
    for (const write of stayWrites) {
      if (Object.keys(write.data).length === 0) continue;
      await tx.reservation.update({ where: { id: write.id }, data: write.data });
    }
    return next;
  });

  for (const write of stayWrites) updated.push(write.row);
  return { ...summary(groupId, updated, skipped, 0), group: saved };
}
