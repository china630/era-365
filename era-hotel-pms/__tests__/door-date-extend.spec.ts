import { patchReservationFull } from '@/lib/services/reservation-full.service';

jest.mock('@/lib/reservation-audit', () => ({
  loadReservationAuditSnapshot: jest.fn().mockResolvedValue(null),
  recordReservationDiff: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('@/lib/prisma', () => ({
  prisma: {
    reservation: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
    room: { findUnique: jest.fn() },
    roomTypeRate: { findMany: jest.fn().mockResolvedValue([]) },
    reservationGuest: { deleteMany: jest.fn(), createMany: jest.fn(), findMany: jest.fn() },
    $transaction: jest.fn(),
  },
}));

const { prisma } = jest.requireMock('@/lib/prisma') as {
  prisma: {
    reservation: { findUnique: jest.Mock; findMany: jest.Mock; update: jest.Mock };
    room: { findUnique: jest.Mock };
  };
};

const room = {
  id: 'room-709',
  roomNumber: '709',
  roomTypeId: 'rt1',
  status: 'CLEAN',
  inventoryStatus: 'IN_SERVICE',
  maxBed: 2,
  roomType: { adultCapacity: 2 },
};

function stay(adults: number) {
  const pax =
    adults === 1
      ? [{ guestId: 'g1', firstName: 'Ali', lastName: 'Mammadov' }]
      : [
          { guestId: 'g1', firstName: 'Ali', lastName: 'Mammadov' },
          { guestId: 'g2', firstName: 'Leyla', lastName: 'Aliyeva' },
        ];
  return {
    id: 'stay-1',
    status: 'CONFIRMED',
    roomId: 'room-709',
    roomTypeId: 'rt1',
    givenRoomTypeId: null,
    guestId: 'g1',
    adults,
    shareEligible: false,
    shareGender: null,
    shareBedIndex: null,
    checkInDate: new Date('2026-12-20T10:00:00.000Z'),
    checkOutDate: new Date('2026-12-24T08:00:00.000Z'),
    guest: { fullName: 'Ali Mammadov', sex: 'M' },
    paxGuests: pax,
    ratePlanId: 'rp1',
    mealPlanId: null,
    billingMode: 'NORMAL',
    companyId: null,
    agencyId: null,
    salesContractId: null,
    roomPayer: 'GUEST',
  };
}

describe('card date extend on an assigned door', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  async function extend(adults: number) {
    prisma.reservation.findUnique.mockImplementation(async (args: { include?: { guest?: unknown; agency?: unknown } }) => {
      if (args.include?.agency) return { id: 'stay-1', agency: null, source: null };
      return stay(adults);
    });
    prisma.room.findUnique.mockResolvedValue(room);
    prisma.reservation.findMany.mockResolvedValue([
      {
        id: 'other',
        status: 'CONFIRMED',
        roomId: 'room-709',
        roomTypeId: 'rt1',
        shareEligible: false,
        shareGender: null,
        adults: 1,
        checkInDate: new Date('2026-12-26T10:00:00.000Z'),
        checkOutDate: new Date('2026-12-30T08:00:00.000Z'),
        shareBedIndex: null,
        staySlices: [],
        guest: { sex: 'M' },
        agency: null,
      },
    ]);
    return patchReservationFull('stay-1', {
      checkInDate: new Date('2026-12-20T10:00:00.000Z'),
      checkOutDate: new Date('2026-12-28T08:00:00.000Z'),
      shareEligible: false,
      adults,
    });
  }

  it('returns 409 when a normal booking extends into another stay on the same room', async () => {
    await expect(extend(2)).rejects.toMatchObject({ status: 409, code: 'DOOR_BOOKED' });
  });

  it('returns 409 for a single adult when share was not requested', async () => {
    await expect(extend(1)).rejects.toMatchObject({ status: 409, code: 'DOOR_BOOKED' });
  });
});
