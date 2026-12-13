import { todayBakuYmd } from '@era/satellite-kit/time';
import { decimalToNumber } from '@/lib/decimal';
import { prisma } from '@/lib/prisma';
import { createReservation } from '@/lib/services/reservation.service';
import type { ReservationAuditActor } from '@/lib/reservation-audit';
import type { BookingFolioMode } from '@prisma/client';

export async function listBookingStays(groupId: string) {
  const group = await prisma.reservationGroup.findUnique({
    where: { id: groupId },
    include: {
      agency: { select: { id: true, code: true, name: true } },
      allotmentBlock: { select: { id: true, code: true, status: true } },
      reservations: {
        orderBy: { checkInDate: 'asc' },
        include: {
          roomType: { select: { id: true, code: true, name: true } },
          room: { select: { id: true, roomNumber: true } },
          guest: { select: { id: true, fullName: true } },
          bookerGuest: { select: { id: true, fullName: true } },
          company: { select: { id: true, code: true, name: true } },
          paxGuests: { where: { isPrimary: true }, take: 1 },
          ratePlan: { select: { id: true, code: true } },
          folios: {
            select: {
              charges: { select: { amount: true, qty: true } },
              payments: { select: { amount: true } },
            },
          },
        },
      },
    },
  });
  if (!group) throw new Error('Booking (group) not found');
  return {
    ...group,
    reservations: group.reservations.map((stay) => {
      let balance = 0;
      for (const folio of stay.folios) {
        const charges = folio.charges.reduce((sum, row) => sum + decimalToNumber(row.amount) * row.qty, 0);
        const payments = folio.payments.reduce((sum, row) => sum + decimalToNumber(row.amount), 0);
        balance += charges - payments;
      }
      const { folios: _folios, ...rest } = stay;
      return { ...rest, balance };
    }),
  };
}

export async function updateBookingEnvelope(
  groupId: string,
  input: {
    name?: string | null;
    agencyId?: string | null;
    folioMode?: BookingFolioMode;
    allotmentBlockId?: string | null;
    checkInDate?: Date | null;
    checkOutDate?: Date | null;
    notes?: string | null;
  },
) {
  return prisma.reservationGroup.update({
    where: { id: groupId },
    data: {
      name: input.name === undefined ? undefined : input.name,
      agencyId: input.agencyId === undefined ? undefined : input.agencyId,
      folioMode: input.folioMode,
      allotmentBlockId: input.allotmentBlockId === undefined ? undefined : input.allotmentBlockId,
      checkInDate: input.checkInDate === undefined ? undefined : input.checkInDate,
      checkOutDate: input.checkOutDate === undefined ? undefined : input.checkOutDate,
      notes: input.notes === undefined ? undefined : input.notes,
    },
  });
}

/** Add one RoomStay (Reservation) under a Booking — variant A. */
export async function addStayToBooking(input: {
  groupId: string;
  roomTypeId: string;
  guestId: string;
  ratePlanId: string;
  mealPlanId?: string;
  checkInDate: Date;
  checkOutDate: Date;
  paymentMethod: string | null;
  agencyId?: string;
  companyId?: string;
  salesContractId?: string;
  roomPayer?: 'GUEST' | 'AGENCY' | 'COMPANY';
  commissionBasis?: 'GROSS' | 'NET';
  booker?: string | null;
  bookerGuestId?: string | null;
  guestRep?: string | null;
  paidBy?: string | null;
  contractRef?: string | null;
  sourceId?: string;
  adults?: number;
  audit?: ReservationAuditActor;
}) {
  const group = await prisma.reservationGroup.findUnique({ where: { id: input.groupId } });
  if (!group) throw new Error('Booking (group) not found');

  return createReservation({
    roomTypeId: input.roomTypeId,
    guestId: input.guestId,
    ratePlanId: input.ratePlanId,
    mealPlanId: input.mealPlanId,
    agencyId: input.agencyId ?? group.agencyId ?? undefined,
    companyId: input.companyId,
    salesContractId: input.salesContractId,
    roomPayer: input.roomPayer,
    commissionBasis: input.commissionBasis,
    booker: input.booker,
    bookerGuestId: input.bookerGuestId,
    guestRep: input.guestRep,
    paidBy: input.paidBy,
    contractRef: input.contractRef,
    sourceId: input.sourceId,
    groupId: input.groupId,
    checkInDate: input.checkInDate,
    checkOutDate: input.checkOutDate,
    paymentMethod: input.paymentMethod,
    adults: input.adults,
    copyGuestNameToPax: false,
    audit: input.audit,
  });
}

export type GroupBookingStayLine = {
  roomTypeId: string;
  quantity: number;
  adults: number;
  children11_6?: number;
  children5_2?: number;
  children1_0?: number;
  ratePlanId?: string;
  /** Optional per-stay override; defaults to group envelope dates. */
  checkInDate?: Date;
  checkOutDate?: Date;
};

/** Create Booking envelope + N RoomStay rows (1 stay = 1 room). */
export async function createGroupBookingWithStays(input: {
  code?: string;
  name: string;
  agencyId?: string;
  walkInProfileCode?: string | null;
  companyId?: string;
  folioMode?: BookingFolioMode;
  checkInDate: Date;
  checkOutDate: Date;
  guestId: string;
  ratePlanId: string;
  mealPlanId?: string;
  paymentMethod?: string | null;
  sourceId?: string;
  salesContractId?: string;
  roomPayer?: 'GUEST' | 'AGENCY' | 'COMPANY';
  commissionBasis?: 'GROSS' | 'NET';
  booker?: string;
  guestRep?: string;
  paidBy?: string;
  contractRef?: string;
  lines: GroupBookingStayLine[];
  restrictionOverride?: boolean;
  audit?: ReservationAuditActor;
}) {
  if (!input.lines.length) throw new Error('At least one room stay line is required');
  if (!input.name?.trim()) throw new Error('Booking name is required');
  const code =
    input.code?.trim() ||
    `GRP-${todayBakuYmd().replace(/-/g, '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  let groupId: string | null = null;
  try {
    const group = await prisma.reservationGroup.create({
      data: {
        code,
        name: input.name.trim(),
        agencyId: input.agencyId,
        folioMode: input.folioMode ?? 'MASTER',
        checkInDate: input.checkInDate,
        checkOutDate: input.checkOutDate,
      },
    });
    groupId = group.id;

    const stays = [];
    for (const line of input.lines) {
      const qty = Math.max(1, Math.floor(line.quantity));
      const ratePlanId = line.ratePlanId || input.ratePlanId;
      const stayIn = line.checkInDate ?? input.checkInDate;
      const stayOut = line.checkOutDate ?? input.checkOutDate;
      if (stayOut <= stayIn) throw new Error('Stay check-out must be after check-in');
      for (let i = 0; i < qty; i++) {
        const stay = await createReservation({
          roomTypeId: line.roomTypeId,
          guestId: input.guestId,
          ratePlanId,
          mealPlanId: input.mealPlanId,
          agencyId: input.agencyId,
          walkInProfileCode: input.walkInProfileCode ?? null,
          salesContractId: input.salesContractId,
          roomPayer: input.roomPayer,
          commissionBasis: input.commissionBasis,
          sourceId: input.sourceId,
          companyId: input.companyId,
          groupId: group.id,
          checkInDate: stayIn,
          checkOutDate: stayOut,
          paymentMethod: input.paymentMethod ?? null,
          adults: line.adults,
          children11_6: line.children11_6,
          children5_2: line.children5_2,
          children1_0: line.children1_0,
          restrictionOverride: input.restrictionOverride,
          partyBillingMode: 'PRIMARY',
          booker: input.booker,
          guestRep: input.guestRep,
          paidBy: input.paidBy,
          contractRef: input.contractRef,
          /** Booker is a hold on each room until FO fills real party names. */
          copyGuestNameToPax: false,
          audit: input.audit,
        });
        stays.push(stay);
      }
    }

    return { group, stays, stayCount: stays.length };
  } catch (err) {
    if (groupId) {
      try {
        await rollbackPartialGroup(groupId);
      } catch (rollbackErr) {
        const reason = err instanceof Error ? err.message : 'GROUP_CREATE_FAILED';
        const rollback = rollbackErr instanceof Error ? rollbackErr.message : 'ROLLBACK_FAILED';
        throw new Error(`GROUP_CREATE_ROLLBACK_FAILED:${reason}:${rollback}`);
      }
    }
    throw err;
  }
}

/** Remove stays and the envelope when a later room fails, so a retry does not stack a partial group. */
async function rollbackPartialGroup(groupId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const stays = await tx.reservation.findMany({
      where: { groupId },
      select: { id: true },
    });
    const ids = stays.map((row: { id: string }) => row.id);
    if (ids.length > 0) {
      await tx.reservationGuest.deleteMany({ where: { reservationId: { in: ids } } });
      await tx.reservationDailyRate.deleteMany({ where: { reservationId: { in: ids } } });
      await tx.reservationStaySlice.deleteMany({ where: { reservationId: { in: ids } } });
      await tx.reservationNote.deleteMany({ where: { reservationId: { in: ids } } });
      await tx.reservationPackageLine.deleteMany({ where: { reservationId: { in: ids } } });
      await tx.satelliteAuditLog.deleteMany({
        where: { entityType: 'Reservation', entityId: { in: ids } },
      });
      await tx.reservation.deleteMany({ where: { id: { in: ids } } });
    }
    await tx.reservationGroup.delete({ where: { id: groupId } });
  });
}

/** Attach a lone RoomStay to a new Booking envelope (so FO can add more rooms). */
export async function ensureBookingGroupForReservation(reservationId: string): Promise<string> {
  const res = await prisma.reservation.findUnique({ where: { id: reservationId } });
  if (!res) throw new Error('Reservation not found');
  if (res.groupId) return res.groupId;

  const code = `GRP-${todayBakuYmd().replace(/-/g, '')}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
  const group = await prisma.reservationGroup.create({
    data: {
      code,
      agencyId: res.agencyId,
      folioMode: 'INDIVIDUAL',
      checkInDate: res.checkInDate,
      checkOutDate: res.checkOutDate,
    },
  });
  await prisma.reservation.update({
    where: { id: reservationId },
    data: { groupId: group.id },
  });
  return group.id;
}

/**
 * Add another room (RoomStay) cloning product fields from the source stay.
 * Creates a Booking group first when the source stay is still standalone.
 */
export async function addRoomStayFromReservation(
  reservationId: string,
  audit?: ReservationAuditActor,
) {
  const src = await prisma.reservation.findUnique({ where: { id: reservationId } });
  if (!src) throw new Error('Reservation not found');
  const groupId = await ensureBookingGroupForReservation(reservationId);
  return addStayToBooking({
    groupId,
    roomTypeId: src.roomTypeId,
    guestId: src.guestId,
    ratePlanId: src.ratePlanId,
    mealPlanId: src.mealPlanId ?? undefined,
    checkInDate: src.checkInDate,
    checkOutDate: src.checkOutDate,
    paymentMethod: src.paymentMethod,
    agencyId: src.agencyId ?? undefined,
    companyId: src.companyId ?? undefined,
    salesContractId: src.salesContractId ?? undefined,
    roomPayer: src.roomPayer,
    commissionBasis: src.commissionBasis,
    booker: src.booker,
    bookerGuestId: src.bookerGuestId,
    guestRep: src.guestRep,
    paidBy: src.paidBy,
    contractRef: src.contractRef,
    sourceId: src.sourceId ?? undefined,
    adults: src.adults,
    audit,
  });
}
