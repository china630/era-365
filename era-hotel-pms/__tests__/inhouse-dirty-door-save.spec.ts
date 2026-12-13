import { patchReservationFull } from '@/lib/services/reservation-full.service';

jest.mock('@/lib/reservation-audit', () => ({
  loadReservationAuditSnapshot: jest.fn(async () => ({ fields: [] })),
  recordReservationDiff: jest.fn(async () => undefined),
  recordReservationAudit: jest.fn(async () => undefined),
}));

jest.mock('@/lib/services/business-date.service', () => ({
  getCurrentBusinessDate: jest.fn(async () => new Date('2026-12-13T08:00:00.000Z')),
  assertBusinessDayOpenForPosting: jest.fn(async () => undefined),
}));

jest.mock('@/lib/services/medical-package-stamp.service', () => ({
  stampMedicalPackagesForReservation: jest.fn(async () => undefined),
}));

jest.mock('@/lib/services/transfer.service', () => ({
  listActiveTransferOrdersForStay: jest.fn(async () => []),
  cancelTransfer: jest.fn(),
  detachStayFromTransfer: jest.fn(),
}));

jest.mock('@/lib/services/inventory-guard.service', () => {
  const actual = jest.requireActual('@/lib/services/inventory-guard.service');
  return {
    ...actual,
    sellStatesForType: jest.fn(async () => ({
      states: [],
      roomType: { id: 'type-stwn', baseQuota: 20, overbookAllowance: 0, adultCapacity: 2 },
    })),
  };
});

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

jest.mock('@/lib/services/rate-restrictions.service', () => ({
  assertStayRateRestrictions: jest.fn(async () => undefined),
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

jest.mock('@/lib/channel/channel-ari-hooks', () => ({
  scheduleChannelAriPush: jest.fn(),
}));

jest.mock('@/lib/services/stay-operational-readiness.service', () => ({
  collectStayOperationalGaps: jest.fn(async () => []),
}));

jest.mock('@/lib/prisma', () => ({
  prisma: {
    reservation: {
      findUnique: jest.fn(),
      findFirst: jest.fn(async () => null),
      findMany: jest.fn(async () => []),
      update: jest.fn(),
      count: jest.fn(async () => 0),
    },
    reservationGuest: {
      updateMany: jest.fn(async () => ({ count: 0 })),
      findMany: jest.fn(async () => []),
    },
    room: { findUnique: jest.fn(), update: jest.fn() },
    roomType: {
      findUnique: jest.fn(async () => ({
        id: 'type-stwn',
        code: 'STWN',
        baseQuota: 20,
        overbookAllowance: 0,
        adultCapacity: 2,
      })),
    },
    roomChangePlan: {
      updateMany: jest.fn(async () => ({ count: 0 })),
      findMany: jest.fn(async () => []),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 'plan-1', ...data })),
      update: jest.fn(),
    },
    reservationStaySlice: {
      findMany: jest.fn(async () => []),
      update: jest.fn(),
      deleteMany: jest.fn(async () => ({ count: 0 })),
      createMany: jest.fn(async () => ({ count: 0 })),
    },
    tourBooking: { findMany: jest.fn(async () => []) },
    folioCharge: {
      count: jest.fn(async () => 0),
      findMany: jest.fn(async () => []),
    },
    ratePlan: {
      findUnique: jest.fn(async () => ({ id: 'rp-1', code: 'BAR', medicalFlag: false })),
    },
    reservationDailyRate: {
      aggregate: jest.fn(async () => ({ _sum: { amount: null } })),
      deleteMany: jest.fn(async () => ({ count: 0 })),
    },
    reservationNote: {
      upsert: jest.fn(async ({ create }: { create: Record<string, unknown> }) => create),
    },
    housekeepingTask: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 'task-1', ...data })),
    },
    stay: { findFirst: jest.fn(async () => null) },
    user: { findMany: jest.fn(async () => []) },
    $transaction: jest.fn(),
  },
}));

const { prisma } = jest.requireMock('@/lib/prisma') as {
  prisma: {
    reservation: { findUnique: jest.Mock; update: jest.Mock };
    room: { findUnique: jest.Mock; update: jest.Mock };
    roomChangePlan: { create: jest.Mock };
    reservationNote: { upsert: jest.Mock };
    housekeepingTask: { create: jest.Mock };
    $transaction: jest.Mock;
  };
};

const ROOM_711 = 'room-711';
const ROOM_511 = 'room-511';
const ROOM_512 = 'room-512';
const TYPE = 'type-stwn';

type DoorHk = 'DIRTY' | 'CLEAN' | 'INSPECTED' | 'OOS';

function door(id: string, number: string, hk: DoorHk) {
  const inventory = hk === 'OOS' ? 'OOS' : 'IN_SERVICE';
  const status = hk === 'OOS' ? 'OOS' : hk;
  const hkCondition = hk === 'OOS' ? 'DIRTY' : hk;
  return {
    id,
    roomNumber: number,
    roomTypeId: TYPE,
    status,
    hkCondition,
    inventoryStatus: inventory,
    inventoryReason: null,
    deleted: false,
    maxBed: 2,
    roomType: { id: TYPE, code: 'STWN', adultCapacity: 2 },
  };
}

const checkInDate = new Date('2026-12-10T10:00:00.000Z');
const checkOutDate = new Date('2026-12-24T08:00:00.000Z');

function stay(status: 'IN_HOUSE' | 'CONFIRMED', roomId: string) {
  return {
    id: 'stay-1',
    organizationId: 'org-1',
    status,
    roomId,
    roomTypeId: TYPE,
    givenRoomTypeId: null,
    guestId: 'g1',
    adults: 1,
    children11_6: 0,
    children5_2: 0,
    children1_0: 0,
    shareEligible: false,
    shareGender: null,
    shareBedIndex: null,
    checkInDate,
    checkOutDate,
    guest: {
      id: 'g1',
      fullName: 'Ali Mammadov',
      firstName: 'Ali',
      lastName: 'Mammadov',
      sex: 'M',
    },
    paxGuests: [
      {
        guestId: 'g1',
        firstName: 'Ali',
        lastName: 'Mammadov',
        isPrimary: true,
        medicalPackageCode: null,
        guest: { id: 'g1', fullName: 'Ali Mammadov', sex: 'M' },
      },
    ],
    ratePlanId: 'rp-1',
    ratePlan: { id: 'rp-1', code: 'BAR', medicalFlag: false, pricePerNight: 100 },
    mealPlanId: null,
    billingMode: 'NORMAL',
    companyId: null,
    agencyId: null,
    agency: null,
    source: null,
    salesContractId: null,
    roomPayer: 'GUEST',
    commissionBasis: 'GROSS',
    partyBillingMode: 'PRIMARY',
    useManualRate: false,
    room: { id: roomId, roomNumber: roomId === ROOM_711 ? '711' : '511', roomTypeId: TYPE },
    roomType: { id: TYPE, code: 'STWN', adultCapacity: 2 },
    givenRoomType: null,
    notes: [],
    roomChanges: [],
    dailyRates: [],
    attachments: [],
    staySlices: [],
    tariffChanges: [],
    folios: [],
    fiscalDocuments: [],
    totalAmount: 0,
    discountPercent: null,
    manualDailyRate: null,
    creditLimitAzn: null,
    isLocked: false,
    medicalPackageCode: null,
  };
}

const doors = new Map<string, ReturnType<typeof door>>();
let current = stay('IN_HOUSE', ROOM_711);

function hkWrites(roomId: string) {
  return prisma.room.update.mock.calls
    .map((call) => call[0] as { where: { id: string }; data: { hkCondition?: string; status?: string } })
    .filter((call) => call.where.id === roomId);
}

beforeEach(() => {
  jest.clearAllMocks();
  doors.clear();
  doors.set(ROOM_711, door(ROOM_711, '711', 'DIRTY'));
  doors.set(ROOM_511, door(ROOM_511, '511', 'CLEAN'));
  doors.set(ROOM_512, door(ROOM_512, '512', 'DIRTY'));
  current = stay('IN_HOUSE', ROOM_711);
  prisma.reservation.findUnique.mockImplementation(async () => current);
  prisma.reservation.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
    Object.assign(current, data);
    return current;
  });
  prisma.room.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => doors.get(where.id) ?? null);
  prisma.room.update.mockImplementation(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
    const row = doors.get(where.id);
    if (row) Object.assign(row, data);
    return row;
  });
  prisma.$transaction.mockImplementation(async (fn: unknown) => {
    if (typeof fn === 'function') return fn(prisma);
    return fn;
  });
});

describe('IN_HOUSE card save while the occupied door is DIRTY', () => {
  it('moves 711 DIRTY onto 511 CLEAN and leaves the vacated door DIRTY', async () => {
    const saved = await patchReservationFull('stay-1', {
      roomId: ROOM_511,
      checkInDate,
      checkOutDate,
      shareEligible: false,
    });
    expect(saved.roomId).toBe(ROOM_511);
    expect(current.roomId).toBe(ROOM_511);
    const vacated = hkWrites(ROOM_711);
    expect(vacated.some((call) => call.data.hkCondition === 'DIRTY' && call.data.status === 'DIRTY')).toBe(true);
    expect(prisma.housekeepingTask.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ roomId: ROOM_711, status: 'PENDING' }),
      }),
    );
  });

  it('moves 711 DIRTY onto 511 INSPECTED', async () => {
    doors.set(ROOM_511, door(ROOM_511, '511', 'INSPECTED'));
    const saved = await patchReservationFull('stay-1', {
      roomId: ROOM_511,
      checkInDate,
      checkOutDate,
      shareEligible: false,
    });
    expect(saved.roomId).toBe(ROOM_511);
    expect(hkWrites(ROOM_711).some((call) => call.data.hkCondition === 'DIRTY')).toBe(true);
  });

  it('rejects an immediate move onto a DIRTY target and names that door', async () => {
    await expect(
      patchReservationFull('stay-1', {
        roomId: ROOM_512,
        checkInDate,
        checkOutDate,
        shareEligible: false,
      }),
    ).rejects.toThrow('Room 512 is DIRTY; must be AVAILABLE, CLEAN, or INSPECTED to assign');
    expect(current.roomId).toBe(ROOM_711);
    expect(prisma.roomChangePlan.create).not.toHaveBeenCalled();
    expect(hkWrites(ROOM_711)).toEqual([]);
  });

  it('extends the stay and saves a note on the occupied DIRTY door without a room change', async () => {
    const later = new Date('2026-12-26T08:00:00.000Z');
    const saved = await patchReservationFull('stay-1', {
      checkInDate,
      checkOutDate: later,
      shareEligible: false,
      notes: { GENERAL: 'extra night' },
    });
    expect(saved.roomId).toBe(ROOM_711);
    expect(current.checkOutDate).toEqual(later);
    expect(prisma.reservationNote.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ noteType: 'GENERAL', text: 'extra night' }),
      }),
    );
    expect(prisma.room.update).not.toHaveBeenCalled();
  });
});

describe('pre-arrival cleanliness stays in place', () => {
  it('rejects check-in into a DIRTY door', async () => {
    current = stay('CONFIRMED', ROOM_711);
    current.checkInDate = new Date('2026-12-13T08:00:00.000Z');
    const { checkInReservation } = await import('@/lib/services/reservation.service');
    await expect(checkInReservation('stay-1')).rejects.toThrow(
      'Room 711 is DIRTY; must be CLEAN or INSPECTED to assign',
    );
  });

  it('still reserves a DIRTY in-service door before arrival', async () => {
    doors.set(ROOM_711, door(ROOM_711, '711', 'CLEAN'));
    current = stay('CONFIRMED', ROOM_711);
    current.checkInDate = new Date('2026-12-20T10:00:00.000Z');
    const saved = await patchReservationFull('stay-1', {
      roomId: ROOM_512,
      checkInDate: current.checkInDate,
      checkOutDate,
      shareEligible: false,
    });
    expect(saved.roomId).toBe(ROOM_512);
  });

  it('still refuses a CONFIRMED save onto an out-of-service door', async () => {
    doors.set(ROOM_711, door(ROOM_711, '711', 'OOS'));
    current = stay('CONFIRMED', ROOM_711);
    current.checkInDate = new Date('2026-12-20T10:00:00.000Z');
    await expect(
      patchReservationFull('stay-1', {
        checkInDate: current.checkInDate,
        checkOutDate,
        shareEligible: false,
      }),
    ).rejects.toThrow('Room 711 is OOS; out of service and cannot be reserved');
  });
});
