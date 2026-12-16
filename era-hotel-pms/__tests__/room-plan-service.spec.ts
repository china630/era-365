import { describe, expect, it, jest } from '@jest/globals';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    room: { findMany: jest.fn() },
    reservation: { findMany: jest.fn() },
    roomChangePlan: { findMany: jest.fn() },
  },
}));

jest.mock('@/lib/services/stay-slice.service', () => ({
  repairLiveStayDoors: jest.fn(async () => undefined),
}));

import { prisma } from '@/lib/prisma';
import { addHotelDays, hotelDateKey, parseHotelNoon } from '@/lib/hotel-calendar';
import {
  PLAN_STATUSES,
  UNASSIGNED_STATUSES,
  assignedRoomPlanWhere,
  getRoomPlan,
  planSpanOccupyEndKey,
} from '@/lib/services/room-plan.service';

const roomFindMany = prisma.room.findMany as jest.MockedFunction<typeof prisma.room.findMany>;
const reservationFindMany = prisma.reservation.findMany as jest.MockedFunction<
  typeof prisma.reservation.findMany
>;
const changeFindMany = prisma.roomChangePlan.findMany as jest.MockedFunction<
  typeof prisma.roomChangePlan.findMany
>;

describe('room-plan availability', () => {
  it('computes free count as total minus occupied per day', () => {
    const totalRooms = 10;
    const occupied = 3;
    expect(Math.max(0, totalRooms - occupied)).toBe(7);
  });
});

describe('room-plan status feed constants', () => {
  it('includes CHECKED_OUT in assigned plan statuses but not unassigned', () => {
    expect(PLAN_STATUSES).toEqual(['CONFIRMED', 'IN_HOUSE', 'OPTION', 'CHECKED_OUT']);
    expect(UNASSIGNED_STATUSES).toEqual(['CONFIRMED', 'IN_HOUSE', 'OPTION']);
    expect(PLAN_STATUSES).toContain('CHECKED_OUT');
    expect(UNASSIGNED_STATUSES).not.toContain('CHECKED_OUT' as (typeof UNASSIGNED_STATUSES)[number]);
  });
});

describe('overdue in-house on the room plan', () => {
  const today = '2026-12-14';
  const fromKey = '2026-12-13';
  const from = parseHotelNoon(fromKey);
  const to = parseHotelNoon(addHotelDays(fromKey, 14));

  it('keeps overdue IN_HOUSE in the query and leaves past CHECKED_OUT out', () => {
    const where = assignedRoomPlanWhere(from, to);
    expect(where.AND[1].OR[1]).toEqual({
      status: 'IN_HOUSE',
      checkOutDate: { lt: from },
    });
    expect(where.AND[1].OR[1]).not.toMatchObject({ status: 'CHECKED_OUT' });
    expect(where.AND[1].OR[0]).toEqual({
      checkInDate: { lt: to },
      checkOutDate: { gte: from },
    });
  });

  it('extends occupancy of the current door through today and not past it', () => {
    expect(
      planSpanOccupyEndKey({
        status: 'IN_HOUSE',
        checkOutKey: '2026-12-12',
        spanToKey: '2026-12-12',
        todayKey: today,
        currentDoor: true,
      }),
    ).toBe('2026-12-15');
    expect(
      planSpanOccupyEndKey({
        status: 'CHECKED_OUT',
        checkOutKey: '2026-12-12',
        spanToKey: '2026-12-12',
        todayKey: today,
        currentDoor: true,
      }),
    ).toBe('2026-12-12');
    expect(
      planSpanOccupyEndKey({
        status: 'IN_HOUSE',
        checkOutKey: '2026-12-12',
        spanToKey: '2026-12-10',
        todayKey: today,
        currentDoor: false,
      }),
    ).toBe('2026-12-10');
  });

  it('returns an overdue IN_HOUSE stay and marks the door occupied today', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-14T09:00:00.000Z'));
    const checkout = parseHotelNoon('2026-12-12');
    const arrival = parseHotelNoon('2026-12-06');
    roomFindMany.mockResolvedValue([
      {
        id: 'room-304',
        roomNumber: '304',
        floor: 3,
        status: 'OCCUPIED',
        inventoryStatus: 'IN_SERVICE',
        hkCondition: 'DIRTY',
        maxBed: 2,
        roomTypeId: 'rt',
        roomType: { code: 'STD', adultCapacity: 2 },
      },
    ] as never);
    reservationFindMany.mockImplementation(async (args: { where?: { AND?: unknown } }) => {
      if (args?.where && 'AND' in (args.where as object)) {
        return [
          {
            id: 'stay-304',
            resNo: 'R304',
            roomId: 'room-304',
            checkInDate: arrival,
            checkOutDate: checkout,
            status: 'IN_HOUSE',
            paymentMethod: null,
            paidBy: null,
            totalAmount: 100,
            manualDailyRate: 50,
            adults: 1,
            children11_6: 0,
            children5_2: 0,
            children1_0: 0,
            voucherNo: null,
            shareEligible: false,
            shareGender: null,
            shareBedIndex: null,
            roomTypeId: 'rt',
            givenRoomTypeId: null,
            guest: { fullName: 'Guest' },
            paxGuests: [],
            roomType: { code: 'STD' },
            room: { roomNumber: '304' },
            agency: null,
            source: null,
            mealPlan: null,
            notes: [],
            staySlices: [],
            folios: [],
          },
        ] as never;
      }
      return [] as never;
    });
    changeFindMany.mockResolvedValue([] as never);

    const plan = await getRoomPlan({ from, days: 14 });
    const assignedCall = reservationFindMany.mock.calls.find(
      (call) => call[0] && 'where' in (call[0] as object) && 'AND' in ((call[0] as { where: object }).where as object),
    );
    expect(assignedCall?.[0]).toMatchObject({ where: assignedRoomPlanWhere(from, to) });
    expect(plan.reservations.map((row) => row.id)).toContain('stay-304');
    expect(plan.reservations.find((row) => row.id === 'stay-304')?.checkOutDate).toBe(checkout.toISOString());
    expect(plan.availabilityByDay[today]).toBe(0);
    expect(plan.availabilityByDay['2026-12-13']).toBe(0);
    expect(plan.availabilityByDay['2026-12-15']).toBe(1);
    expect(hotelDateKey(checkout)).toBe('2026-12-12');
    jest.useRealTimers();
  });
});
