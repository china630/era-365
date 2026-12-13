import { addRoomStayFromReservation, createGroupBookingWithStays } from '@/lib/services/booking-stays.service';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    reservationGroup: { findUnique: jest.fn(), create: jest.fn(), delete: jest.fn() },
    reservation: { findUnique: jest.fn(), findMany: jest.fn(), update: jest.fn(), deleteMany: jest.fn() },
    reservationGuest: { deleteMany: jest.fn() },
    reservationDailyRate: { deleteMany: jest.fn() },
    reservationStaySlice: { deleteMany: jest.fn() },
    reservationNote: { deleteMany: jest.fn() },
    reservationPackageLine: { deleteMany: jest.fn() },
    satelliteAuditLog: { deleteMany: jest.fn() },
    $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => {
      const { prisma: db } = jest.requireMock('@/lib/prisma') as { prisma: unknown };
      return fn(db);
    }),
  },
}));

jest.mock('@/lib/services/reservation.service', () => ({
  createReservation: jest.fn(),
}));

const { prisma } = jest.requireMock('@/lib/prisma') as {
  prisma: {
    reservationGroup: { findUnique: jest.Mock; create: jest.Mock; delete: jest.Mock };
    reservation: { findUnique: jest.Mock; findMany: jest.Mock; deleteMany: jest.Mock };
    reservationGuest: { deleteMany: jest.Mock };
    satelliteAuditLog: { deleteMany: jest.Mock };
  };
};
const { createReservation } = jest.requireMock('@/lib/services/reservation.service') as {
  createReservation: jest.Mock;
};

const checkIn = new Date('2026-12-20T10:00:00.000Z');
const checkOut = new Date('2026-12-25T08:00:00.000Z');

function bookingInput(lines = 3) {
  return {
    code: 'GRP-ATOMIC',
    name: 'Spring',
    checkInDate: checkIn,
    checkOutDate: checkOut,
    guestId: 'guest',
    ratePlanId: 'rate',
    lines: [{ roomTypeId: 'rt', quantity: lines, adults: 1 }],
  };
}

describe('atomic group create', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.reservationGroup.create.mockResolvedValue({ id: 'g-new', code: 'GRP-ATOMIC' });
    prisma.reservation.findMany.mockResolvedValue([{ id: 'stay-1' }, { id: 'stay-2' }]);
    prisma.reservationGroup.delete.mockResolvedValue({ id: 'g-new' });
    prisma.reservation.deleteMany.mockResolvedValue({ count: 2 });
    prisma.reservationGuest.deleteMany.mockResolvedValue({ count: 2 });
    prisma.satelliteAuditLog.deleteMany.mockResolvedValue({ count: 0 });
  });

  it('rolls back the envelope when a later room fails availability', async () => {
    let n = 0;
    createReservation.mockImplementation(async () => {
      n += 1;
      if (n === 3) throw new Error('No availability for room type');
      return { id: `stay-${n}` };
    });
    await expect(createGroupBookingWithStays(bookingInput(3))).rejects.toThrow('No availability for room type');
    expect(prisma.reservation.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ['stay-1', 'stay-2'] } },
    });
    expect(prisma.reservationGroup.delete).toHaveBeenCalledWith({ where: { id: 'g-new' } });
    expect(createReservation).toHaveBeenCalledTimes(3);
  });

  it('keeps the group when every room is created', async () => {
    createReservation.mockImplementation(async () => ({ id: 'stay-ok' }));
    const result = await createGroupBookingWithStays(bookingInput(2));
    expect(result.stayCount).toBe(2);
    expect(prisma.reservationGroup.delete).not.toHaveBeenCalled();
  });
});

describe('add room from an existing stay', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    createReservation.mockResolvedValue({ id: 'stay-new' });
    prisma.reservationGroup.findUnique.mockResolvedValue({ id: 'g1', agencyId: null });
  });

  it('copies a guest payer, commission basis, and booker so a company without a contract still adds a room', async () => {
    prisma.reservation.findUnique.mockResolvedValue({
      id: 'src',
      groupId: 'g1',
      roomTypeId: 'rt',
      guestId: 'guest',
      ratePlanId: 'rate',
      mealPlanId: null,
      checkInDate: checkIn,
      checkOutDate: checkOut,
      paymentMethod: null,
      agencyId: null,
      companyId: 'co',
      salesContractId: null,
      sourceId: null,
      adults: 2,
      roomPayer: 'GUEST',
      commissionBasis: 'NET',
      booker: 'Ada Booker',
      bookerGuestId: 'bg',
      guestRep: 'Rep',
      paidBy: 'Guest',
      contractRef: null,
    });
    await addRoomStayFromReservation('src');
    expect(createReservation).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: 'co',
        salesContractId: undefined,
        roomPayer: 'GUEST',
        commissionBasis: 'NET',
        booker: 'Ada Booker',
        bookerGuestId: 'bg',
        guestRep: 'Rep',
        paidBy: 'Guest',
        groupId: 'g1',
      }),
    );
  });
});
