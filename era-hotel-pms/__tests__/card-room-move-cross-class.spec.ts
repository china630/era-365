import { RoomTypeSettlementRequiredError } from '@/lib/services/room-move-request.service';

jest.mock('@/lib/reservation-audit', () => ({
  loadReservationAuditSnapshot: jest.fn(async () => ({ fields: [] })),
  recordReservationDiff: jest.fn(async () => undefined),
  recordReservationAudit: jest.fn(async () => undefined),
}));

jest.mock('@/lib/services/business-date.service', () => ({
  getCurrentBusinessDate: jest.fn(async () => new Date('2026-12-13T08:00:00.000Z')),
}));

jest.mock('@/lib/services/booking-folio.service', () => ({
  ensurePartyGuestFolios: jest.fn(async () => undefined),
  reconcilePartyFolios: jest.fn(async () => undefined),
  ensurePrimaryAndGuestFolios: jest.fn(async () => undefined),
}));

jest.mock('@/lib/services/folio-deposit.service', () => ({
  moveHeldDepositsOntoFolio: jest.fn(async () => undefined),
}));

jest.mock('@/lib/services/reservation-pricing.service', () => ({
  recalcReservationDailyRates: jest.fn(async () => undefined),
}));

jest.mock('@/lib/services/reservation.service', () => ({
  assertNamedGuestsFreeOnStay: jest.fn(async () => undefined),
  updateReservationSchedule: jest.fn(async (_id: string, input: { roomId?: string }) => ({
    id: 'stay-1',
    roomId: input.roomId,
  })),
}));

jest.mock('@/lib/services/share-assignment.service', () => ({
  reservationIsOta: jest.fn(async () => false),
  assertRoomShareAssignable: jest.fn(async () => ({
    shareBedIndex: null,
    joiningPool: false,
    shareEligible: false,
    shareGender: null,
    autoShare: false,
  })),
  roomStatusAllowedForBooking: jest.fn(() => true),
  roomStatusAllowedForShareAssign: jest.fn(() => true),
  listShareNeighborsOnDoor: jest.fn(async () => []),
}));

jest.mock('@/lib/services/room-move-door.service', () => ({
  settleVacatedDoorAfterMove: jest.fn(async () => undefined),
}));

jest.mock('@/lib/integration/guest-lifecycle-events', () => ({
  dispatchRoomChanged: jest.fn(async () => undefined),
  fanOutClinicMedicalPackages: jest.fn(async () => undefined),
  dispatchGuestDeparted: jest.fn(async () => undefined),
}));

jest.mock('@/lib/integration/clinic-program-codes', () => ({
  clinicProgramCodeForEvent: jest.fn(async () => undefined),
  acceptGuestPackageCode: jest.fn(async () => null),
}));

jest.mock('@/lib/prisma', () => ({
  prisma: {
    reservation: {
      findUnique: jest.fn(),
      findFirst: jest.fn(async () => null),
      update: jest.fn(),
    },
    room: { findUnique: jest.fn() },
    roomChangePlan: {
      updateMany: jest.fn(async () => ({ count: 0 })),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 'plan-1', ...data })),
    },
    folioCharge: {
      count: jest.fn(async () => 0),
      findMany: jest.fn(async () => []),
    },
    ratePlan: {
      findUnique: jest.fn(async () => ({ id: 'rp-1', code: 'BAR', medicalFlag: false })),
    },
    reservationGuest: {
      updateMany: jest.fn(async () => ({ count: 0 })),
      findMany: jest.fn(async () => []),
    },
    reservationDailyRate: {
      aggregate: jest.fn(async () => ({ _sum: { amount: null } })),
      deleteMany: jest.fn(async () => ({ count: 0 })),
    },
    user: { findMany: jest.fn(async () => []) },
    $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => {
      const { prisma } = jest.requireMock('@/lib/prisma') as { prisma: unknown };
      return fn(prisma);
    }),
  },
}));

const STWN = 'type-stwn';
const JSUIT = 'type-jsuit';
const ROOM_403 = 'room-403';
const ROOM_411 = 'room-411';

const { prisma } = jest.requireMock('@/lib/prisma') as {
  prisma: {
    reservation: { findUnique: jest.Mock; update: jest.Mock };
    room: { findUnique: jest.Mock };
    roomChangePlan: { create: jest.Mock };
  };
};

const { updateReservationSchedule } = jest.requireMock('@/lib/services/reservation.service') as {
  updateReservationSchedule: jest.Mock;
};

function stay(status: 'CONFIRMED' | 'IN_HOUSE') {
  return {
    id: 'stay-1',
    organizationId: 'org-1',
    status,
    roomId: ROOM_403,
    roomTypeId: STWN,
    givenRoomTypeId: null,
    guestId: 'g1',
    adults: 1,
    shareEligible: false,
    shareGender: null,
    shareBedIndex: null,
    checkInDate: new Date(status === 'IN_HOUSE' ? '2026-12-10T10:00:00.000Z' : '2026-12-20T10:00:00.000Z'),
    checkOutDate: new Date('2026-12-24T08:00:00.000Z'),
    guest: { id: 'g1', fullName: 'Test Guest', sex: 'F', firstName: 'Test', lastName: 'Guest' },
    paxGuests: [
      {
        guestId: 'g1',
        firstName: 'Test',
        lastName: 'Guest',
        isPrimary: true,
        medicalPackageCode: null,
      },
    ],
    ratePlanId: 'rp-1',
    ratePlan: { id: 'rp-1', code: 'BAR', medicalFlag: false },
    mealPlanId: null,
    billingMode: 'NORMAL',
    companyId: null,
    agencyId: null,
    salesContractId: null,
    roomPayer: 'GUEST',
    commissionBasis: 'GROSS',
    partyBillingMode: 'PRIMARY',
    useManualRate: false,
    room: { id: ROOM_403, roomNumber: '403', roomTypeId: STWN },
    roomType: { id: STWN, code: 'STWN' },
    givenRoomType: null,
    notes: [],
    roomChanges: [],
    dailyRates: [],
    attachments: [],
    staySlices: [],
    tariffChanges: [],
    totalAmount: 0,
    discountPercent: null,
    manualDailyRate: null,
    creditLimitAzn: null,
    isLocked: false,
  };
}

const room403 = {
  id: ROOM_403,
  roomNumber: '403',
  roomTypeId: STWN,
  status: 'CLEAN',
  hkCondition: 'CLEAN',
  inventoryStatus: 'IN_SERVICE',
  maxBed: 2,
  roomType: { adultCapacity: 2, code: 'STWN' },
};

const room411 = {
  id: ROOM_411,
  roomNumber: '411',
  roomTypeId: JSUIT,
  status: 'CLEAN',
  hkCondition: 'CLEAN',
  inventoryStatus: 'IN_SERVICE',
  maxBed: 2,
  roomType: { adultCapacity: 2, code: 'JSUIT' },
};

describe('cross-class card room move 403 STWN → 411 JSUIT', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.room.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => {
      if (where.id === ROOM_403) return room403;
      if (where.id === ROOM_411) return room411;
      return null;
    });
    prisma.reservation.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      ...stay('CONFIRMED'),
      ...data,
    }));
  });

  it('refuses a CONFIRMED move once when settlement is missing', async () => {
    prisma.reservation.findUnique.mockResolvedValue(stay('CONFIRMED'));
    const { patchReservationFull } = await import('@/lib/services/reservation-full.service');
    await expect(
      patchReservationFull('stay-1', {
        roomId: ROOM_411,
        roomTypeId: STWN,
        givenRoomTypeId: JSUIT,
      }),
    ).rejects.toBeInstanceOf(RoomTypeSettlementRequiredError);
    expect(prisma.reservation.update).not.toHaveBeenCalled();
    expect(updateReservationSchedule).not.toHaveBeenCalled();
  });

  it('CONFIRMED HOTEL settlement moves the room and stores the given type on the first save', async () => {
    prisma.reservation.findUnique.mockResolvedValue(stay('CONFIRMED'));
    const { patchReservationFull } = await import('@/lib/services/reservation-full.service');
    await patchReservationFull('stay-1', {
      roomId: ROOM_411,
      roomTypeId: STWN,
      givenRoomTypeId: JSUIT,
      settlement: 'HOTEL',
    });
    expect(updateReservationSchedule).toHaveBeenCalledTimes(1);
    expect(updateReservationSchedule).toHaveBeenCalledWith(
      'stay-1',
      expect.objectContaining({ roomId: ROOM_411, allowCompUpgrade: true }),
    );
    const givenWrites = prisma.reservation.update.mock.calls.filter(
      (call: [{ data: { givenRoomTypeId?: string } }]) => call[0].data.givenRoomTypeId === JSUIT,
    );
    expect(givenWrites.length).toBeGreaterThan(0);
  });

  it('IN_HOUSE HOTEL settlement moves once and keeps the move reason', async () => {
    prisma.reservation.findUnique.mockResolvedValue(stay('IN_HOUSE'));
    const { patchReservationFull } = await import('@/lib/services/reservation-full.service');
    await patchReservationFull('stay-1', {
      roomId: ROOM_411,
      roomTypeId: STWN,
      givenRoomTypeId: JSUIT,
      settlement: 'HOTEL',
      moveReasonCode: 'GUEST_REFUSED',
    });
    expect(updateReservationSchedule).toHaveBeenCalledTimes(1);
    expect(updateReservationSchedule).toHaveBeenCalledWith(
      'stay-1',
      expect.objectContaining({ roomId: ROOM_411, allowCompUpgrade: true }),
    );
    expect(prisma.roomChangePlan.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          toRoomId: ROOM_411,
          fromRoomId: ROOM_403,
          reasonCode: 'GUEST_REFUSED',
        }),
      }),
    );
  });
});
