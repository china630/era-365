import { hotelDateKey, stayCheckIn, stayCheckOut, stayNights } from '@/lib/hotel-calendar';

export const GROUP_DATE_SKIP = {
  CHECKED_OUT: 'CHECKED_OUT',
  CANCELLED: 'CANCELLED',
  NO_SHOW: 'NO_SHOW',
  IN_HOUSE_CHECKIN_LOCKED: 'IN_HOUSE_CHECKIN_LOCKED',
  INVALID_RANGE: 'INVALID_RANGE',
  UNCHANGED: 'UNCHANGED',
  AVAILABILITY: 'AVAILABILITY',
  FAILED: 'FAILED',
} as const;

export type GroupDateSkipReason = (typeof GROUP_DATE_SKIP)[keyof typeof GROUP_DATE_SKIP];

export type GroupDateStay = {
  id: string;
  status: string;
  checkInDate: Date | string;
  checkOutDate: Date | string;
  roomNumber?: string | null;
  guestName?: string | null;
  roomId?: string | null;
  roomTypeId?: string | null;
};

export type GroupDateRequest = {
  checkInDate?: Date | string | null;
  checkOutDate?: Date | string | null;
};

export type GroupDateRoomPlan = {
  reservationId: string;
  roomNumber: string | null;
  guestName: string | null;
  status: string;
  action: 'update' | 'skip';
  reason?: GroupDateSkipReason;
  /** In-house rooms keep the arrival date when the group arrival moves. */
  checkInKept?: boolean;
  checkIn?: string;
  checkOut?: string;
  nights?: number;
  nextCheckIn?: Date;
  nextCheckOut?: Date;
};

function ymd(value: Date | string): string {
  return hotelDateKey(value);
}

/**
 * Which rooms a group date change will touch.
 * Checked-out, cancelled, and no-show rooms are skipped.
 * An in-house room can move its departure; its arrival stays.
 */
export function planGroupDateChange(
  stays: GroupDateStay[],
  input: GroupDateRequest,
): GroupDateRoomPlan[] {
  const requestedIn = input.checkInDate ? ymd(input.checkInDate) : '';
  const requestedOut = input.checkOutDate ? ymd(input.checkOutDate) : '';

  return stays.map((stay) => {
    const base = {
      reservationId: stay.id,
      roomNumber: stay.roomNumber ?? null,
      guestName: stay.guestName ?? null,
      status: stay.status,
    };
    if (stay.status === 'CHECKED_OUT' || stay.status === 'CANCELLED' || stay.status === 'NO_SHOW') {
      return { ...base, action: 'skip' as const, reason: stay.status };
    }

    const currentIn = ymd(stay.checkInDate);
    const currentOut = ymd(stay.checkOutDate);
    let nextIn = requestedIn || currentIn;
    let nextOut = requestedOut || currentOut;
    let checkInKept = false;

    if (stay.status === 'IN_HOUSE' && requestedIn && requestedIn !== currentIn) {
      nextIn = currentIn;
      checkInKept = true;
      if (!requestedOut || requestedOut === currentOut) {
        return {
          ...base,
          action: 'skip' as const,
          reason: GROUP_DATE_SKIP.IN_HOUSE_CHECKIN_LOCKED,
          checkInKept: true,
        };
      }
    }

    if (!nextIn || !nextOut || nextOut <= nextIn) {
      return { ...base, action: 'skip' as const, reason: GROUP_DATE_SKIP.INVALID_RANGE };
    }
    if (nextIn === currentIn && nextOut === currentOut) {
      return { ...base, action: 'skip' as const, reason: GROUP_DATE_SKIP.UNCHANGED };
    }

    return {
      ...base,
      action: 'update' as const,
      checkInKept,
      checkIn: nextIn,
      checkOut: nextOut,
      nights: stayNights(nextIn, nextOut),
      nextCheckIn: stayCheckIn(nextIn),
      nextCheckOut: stayCheckOut(nextOut),
    };
  });
}
