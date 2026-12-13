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
import { isPreArrivalStatus } from '@/lib/group-booking-patch';
import type { ReservationAuditActor } from '@/lib/reservation-audit';

const CLOSED = new Set(['CHECKED_OUT', 'CANCELLED', 'NO_SHOW']);

const POSTED_ROOM_ROLES = ['ROOM', 'CITY_TAX', 'PKG', 'RATE_ADJ'] as const;

type PartySkip =
  | 'AGENCY_REQUIRED_FOR_PAYER'
  | 'COMPANY_REQUIRED_FOR_PAYER'
  | 'CONTRACT_REQUIRED_FOR_PAYER'
  | 'COMMERCIAL_AMEND_REQUIRED';

export type GroupRoomResult = {
  reservationId: string;
  roomNumber: string | null;
  guestName: string | null;
  status: string;
  reason?:
    | GroupDateSkipReason
    | 'COMPANY_FOLIO_HAS_LINES'
    | 'AGENCY_FOLIO_HAS_LINES'
    | 'CLOSED'
    | 'IN_HOUSE'
    | 'NOT_PRE_ARRIVAL'
    | PartySkip;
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
  roomPayer: 'GUEST' | 'AGENCY' | 'COMPANY';
  salesContractId: string | null;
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
    if (stay.status === 'IN_HOUSE' || !isPreArrivalStatus(stay.status)) {
      skipped.push({ ...row, reason: stay.status === 'IN_HOUSE' ? 'IN_HOUSE' : 'NOT_PRE_ARRIVAL' });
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

async function postedRoomCharges(reservationId: string): Promise<number> {
  return prisma.folioCharge.count({
    where: {
      folio: { reservationId },
      revenueCode: { systemRole: { in: [...POSTED_ROOM_ROLES] } },
    },
  });
}

async function loadContractParty(salesContractId: string | null): Promise<{
  agencyId: string | null;
  companyId: string | null;
} | null> {
  if (!salesContractId) return null;
  return prisma.salesContract.findUnique({
    where: { id: salesContractId },
    select: { agencyId: true, companyId: true },
  });
}

/**
 * Agency/company edits must leave the same payer and contract shape as a stay card save.
 * A failing room is skipped; the caller must not write the invalid party onto it.
 */
async function partyChangeBlock(
  stay: StayRow,
  nextAgencyId: string | null,
  nextCompanyId: string | null,
  agencyChanging: boolean,
  companyChanging: boolean,
): Promise<{ skip: PartySkip } | { disconnectContract: boolean }> {
  if (await postedRoomCharges(stay.id)) return { skip: 'COMMERCIAL_AMEND_REQUIRED' };
  const payer = stay.roomPayer ?? 'GUEST';
  if (payer === 'AGENCY' && !nextAgencyId) return { skip: 'AGENCY_REQUIRED_FOR_PAYER' };
  if (payer === 'COMPANY' && !nextCompanyId) return { skip: 'COMPANY_REQUIRED_FOR_PAYER' };
  const contract = await loadContractParty(stay.salesContractId);
  if (payer === 'AGENCY' || payer === 'COMPANY') {
    const matches =
      payer === 'AGENCY'
        ? Boolean(contract?.agencyId) && contract?.agencyId === nextAgencyId
        : Boolean(contract?.companyId) && contract?.companyId === nextCompanyId;
    if (!matches) return { skip: 'CONTRACT_REQUIRED_FOR_PAYER' };
    return { disconnectContract: false };
  }
  const stale =
    Boolean(contract) &&
    ((agencyChanging && Boolean(contract?.agencyId) && contract?.agencyId !== nextAgencyId) ||
      (companyChanging && Boolean(contract?.companyId) && contract?.companyId !== nextCompanyId));
  return { disconnectContract: stale };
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
  let agencyTargets = 0;
  let agencyWrites = 0;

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
    const agencyChanging = input.agencyId !== undefined && input.agencyId !== stay.agencyId;
    const companyChanging = input.companyId !== undefined && input.companyId !== stay.companyId;
    if (agencyChanging) agencyTargets += 1;
    if (agencyChanging && stay.agencyId && (await folioBlocksPartyChange(stay.id, 'AGENCY'))) {
      skipped.push({ ...row, reason: 'AGENCY_FOLIO_HAS_LINES' });
      continue;
    }
    if (companyChanging && stay.companyId && (await folioBlocksPartyChange(stay.id, 'COMPANY'))) {
      skipped.push({ ...row, reason: 'COMPANY_FOLIO_HAS_LINES' });
      continue;
    }
    if (agencyChanging || companyChanging) {
      const nextAgencyId = input.agencyId !== undefined ? input.agencyId : stay.agencyId;
      const nextCompanyId = input.companyId !== undefined ? input.companyId : stay.companyId;
      const party = await partyChangeBlock(stay, nextAgencyId, nextCompanyId, agencyChanging, companyChanging);
      if ('skip' in party) {
        skipped.push({ ...row, reason: party.skip });
        continue;
      }
      if (agencyChanging) {
        data.agency = input.agencyId ? { connect: { id: input.agencyId } } : { disconnect: true };
        agencyWrites += 1;
      }
      if (companyChanging) {
        data.company = input.companyId ? { connect: { id: input.companyId } } : { disconnect: true };
      }
      if (party.disconnectContract) data.salesContract = { disconnect: true };
    }
    if (input.bookerGuestId !== undefined) {
      data.bookerGuest = input.bookerGuestId
        ? { connect: { id: input.bookerGuestId } }
        : { disconnect: true };
    }
    if (bookerName !== undefined) data.booker = bookerName;
    stayWrites.push({ id: stay.id, data, row });
  }

  const groupAgencyId =
    input.agencyId === undefined ? undefined : agencyTargets === 0 || agencyWrites > 0 ? input.agencyId : undefined;

  const saved = await prisma.$transaction(async (tx) => {
    const next = await tx.reservationGroup.update({
      where: { id: groupId },
      data: {
        name: typeof input.name === 'string' ? input.name.trim() : undefined,
        notes: input.notes === undefined ? undefined : input.notes,
        agencyId: groupAgencyId,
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
