import { patchReservationFull } from '@/lib/services/reservation-full.service';
import { listNamedGuestOverlaps } from '@/lib/services/reservation.service';

jest.mock('@/lib/reservation-audit', () => ({
  loadReservationAuditSnapshot: jest.fn(async () => ({ fields: [] })),
  recordReservationDiff: jest.fn(async () => undefined),
}));

jest.mock('@/lib/services/business-date.service', () => ({
  getCurrentBusinessDate: jest.fn(async () => new Date('2026-12-13T08:00:00.000Z')),
  assertBusinessDayOpenForPosting: jest.fn(async () => undefined),
}));

jest.mock('@/lib/services/medical-package-stamp.service', () => ({
  stampMedicalPackagesForReservation: jest.fn(async () => undefined),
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

jest.mock('@/lib/services/rate-restrictions.service', () => ({
  assertStayRateRestrictions: jest.fn(async () => undefined),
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

jest.mock('@/lib/services/guest-double-inhouse', () => ({
  assertGuestsNotDoubleInHouse: jest.fn(async () => undefined),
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

jest.mock('@/lib/services/stay-mobility-sync.service', () => ({
  assertTransferDateDecisionsOrThrow: jest.fn(async () => undefined),
  applyTransferDecisions: jest.fn(async () => undefined),
  proposeTransferShiftsForStay: jest.fn(async () => []),
  cancelReservedToursOutsideStay: jest.fn(async () => undefined),
  listOpenTransfersForStay: jest.fn(async () => []),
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
      update: jest.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => ({
        id: where.id,
        ...data,
      })),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: data.id ?? 'row-new',
        ...data,
      })),
      deleteMany: jest.fn(async () => ({ count: 1 })),
      findMany: jest.fn(async () => []),
    },
    folioDeposit: { count: jest.fn(async () => 0) },
    room: { findUnique: jest.fn(), update: jest.fn() },
    roomType: {
      findUnique: jest.fn(async () => ({
        id: 'type-stwn',
        code: 'STWN',
        baseQuota: 20,
        overbookAllowance: 0,
        adultCapacity: 2,
      })),
      findMany: jest.fn(async () => [
        {
          id: 'type-stwn',
          baseQuota: 20,
          overbookAllowance: 0,
          adultCapacity: 2,
        },
      ]),
    },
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
      upsert: jest.fn(async () => ({})),
      findMany: jest.fn(async () => []),
    },
    reservationNote: {
      upsert: jest.fn(async ({ create }: { create: Record<string, unknown> }) => create),
    },
    reservationStaySlice: {
      findMany: jest.fn(async () => []),
      update: jest.fn(),
      deleteMany: jest.fn(async () => ({ count: 0 })),
      createMany: jest.fn(async () => ({ count: 0 })),
    },
    user: { findMany: jest.fn(async () => []) },
    $transaction: jest.fn(),
  },
}));

const { prisma } = jest.requireMock('@/lib/prisma') as {
  prisma: {
    reservation: { findUnique: jest.Mock; findFirst: jest.Mock; update: jest.Mock };
    reservationGuest: {
      findMany: jest.Mock;
      update: jest.Mock;
      create: jest.Mock;
      deleteMany: jest.Mock;
    };
    room: { findUnique: jest.Mock };
    ratePlan: { findUnique: jest.Mock };
    $transaction: jest.Mock;
  };
};

const { assertStayRateRestrictions } = jest.requireMock('@/lib/services/rate-restrictions.service') as {
  assertStayRateRestrictions: jest.Mock;
};
const { assertTransferDateDecisionsOrThrow } = jest.requireMock(
  '@/lib/services/stay-mobility-sync.service',
) as { assertTransferDateDecisionsOrThrow: jest.Mock };

const TYPE = 'type-stwn';
const ROOM = 'room-711';
const checkInDate = new Date('2026-12-10T10:00:00.000Z');
const checkOutDate = new Date('2026-12-24T08:00:00.000Z');

function stay(patch: Record<string, unknown> = {}) {
  return {
    id: 'stay-1',
    organizationId: 'org-1',
    status: 'IN_HOUSE',
    roomId: ROOM,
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
        id: 'row-1',
        guestId: 'g1',
        firstName: 'Ali',
        lastName: 'Mammadov',
        isPrimary: true,
        medicalPackageCode: null,
      },
    ],
    ratePlanId: 'rp-1',
    ratePlan: { id: 'rp-1', code: 'BAR', medicalFlag: false, pricePerNight: 100 },
    mealPlanId: null,
    billingMode: 'NORMAL',
    companyId: null,
    agencyId: null,
    salesContractId: null,
    roomPayer: 'GUEST',
    commissionBasis: 'GROSS',
    partyBillingMode: 'PRIMARY',
    useManualRate: false,
    medicalPackageCode: null,
    room: { id: ROOM, roomNumber: '711', roomTypeId: TYPE },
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
    ...patch,
  };
}

const door = {
  id: ROOM,
  roomNumber: '711',
  roomTypeId: TYPE,
  status: 'CLEAN',
  hkCondition: 'CLEAN',
  inventoryStatus: 'IN_SERVICE',
  inventoryReason: null,
  deleted: false,
  maxBed: 2,
  roomType: { id: TYPE, code: 'STWN', adultCapacity: 2 },
};

let current = stay();

beforeEach(() => {
  jest.clearAllMocks();
  current = stay();
  prisma.reservation.findUnique.mockImplementation(async () => current);
  prisma.reservation.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
    Object.assign(current, data);
    return current;
  });
  prisma.room.findUnique.mockResolvedValue(door);
  prisma.ratePlan.findUnique.mockResolvedValue({ id: 'rp-1', code: 'BAR', medicalFlag: false });
  const { acceptGuestPackageCode } = jest.requireMock('@/lib/integration/clinic-program-codes') as {
    acceptGuestPackageCode: jest.Mock;
  };
  acceptGuestPackageCode.mockResolvedValue(null);
  prisma.reservationGuest.findMany.mockImplementation(async (args?: { select?: unknown }) => {
    if (args?.select) {
      return current.paxGuests.map((row) => ({
        id: row.id,
        guestId: row.guestId,
        firstName: row.firstName,
        lastName: row.lastName,
        ownsFolio: true,
      }));
    }
    return current.paxGuests.map((row) => ({
      ...row,
      folio: { charges: [], payments: [], deposits: [] },
    }));
  });
  prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma));
});

describe('patchReservationFull card save stability', () => {
  it('does not pass transferDecisions into reservation.update', async () => {
    await patchReservationFull('stay-1', {
      checkInDate,
      checkOutDate,
      notes: { GENERAL: 'phone updated' },
      transferDecisions: [{ orderId: 'ord-1', action: 'KEEP' }],
    });
    const payload = prisma.reservation.update.mock.calls[0][0] as { data: Record<string, unknown> };
    expect(payload.data.transferDecisions).toBeUndefined();
    expect(payload.data.notes).toBeUndefined();
  });

  it('rejects a date change before writing when transfer decisions are missing', async () => {
    assertTransferDateDecisionsOrThrow.mockRejectedValueOnce(
      Object.assign(new Error('Open transfers require SHIFT, KEEP, or CANCEL'), {
        status: 409,
        code: 'TRANSFER_DATE_PENDING',
      }),
    );
    await expect(
      patchReservationFull('stay-1', {
        checkInDate,
        checkOutDate: new Date('2026-12-26T08:00:00.000Z'),
      }),
    ).rejects.toMatchObject({ code: 'TRANSFER_DATE_PENDING' });
    expect(prisma.reservation.update).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('does not keep a date change when a medical package is missing', async () => {
    prisma.ratePlan.findUnique.mockResolvedValue({ id: 'rp-med', code: 'PKG-STANDART', medicalFlag: true });
    current = stay({ ratePlanId: 'rp-med' });
    await expect(
      patchReservationFull('stay-1', {
        checkInDate,
        checkOutDate: new Date('2026-12-26T08:00:00.000Z'),
        ratePlanId: 'rp-med',
        paxGuests: [
          {
            id: 'row-1',
            guestId: 'g1',
            firstName: 'Ali',
            lastName: 'Mammadov',
            medicalPackageCode: null,
          },
        ],
      }),
    ).rejects.toThrow('Select a medical package for each guest');
    expect(prisma.reservation.update).not.toHaveBeenCalled();
    expect(current.checkOutDate).toEqual(checkOutDate);
  });

  it('does not write the stay when the package sell price cannot be resolved', async () => {
    const { acceptGuestPackageCode } = jest.requireMock('@/lib/integration/clinic-program-codes') as {
      acceptGuestPackageCode: jest.Mock;
    };
    acceptGuestPackageCode.mockResolvedValue('PKG-STANDART');
    prisma.ratePlan.findUnique.mockResolvedValue({ id: 'rp-med', code: 'PKG-STANDART', medicalFlag: true });
    current = stay({ ratePlanId: 'rp-med' });
    await expect(
      patchReservationFull('stay-1', {
        checkInDate,
        checkOutDate,
        ratePlanId: 'rp-med',
        paxGuests: [
          {
            id: 'row-1',
            guestId: 'g1',
            firstName: 'Ali',
            lastName: 'Mammadov',
            medicalPackageCode: 'PKG-STANDART',
          },
        ],
      }),
    ).rejects.toThrow();
    expect(prisma.reservation.update).not.toHaveBeenCalled();
    expect(current.checkInDate).toEqual(checkInDate);
    acceptGuestPackageCode.mockResolvedValue(null);
  });

  it('does not apply stop-sell when the card echoes the same hotel dates', async () => {
    await patchReservationFull('stay-1', {
      checkInDate,
      checkOutDate,
      notes: { GENERAL: 'late arrival call' },
    });
    expect(assertStayRateRestrictions).not.toHaveBeenCalled();
    expect(prisma.reservationNote.upsert).toHaveBeenCalled();
  });

  it('checks stop-sell only on nights added by a longer stay', async () => {
    const later = new Date('2026-12-26T08:00:00.000Z');
    await patchReservationFull('stay-1', {
      checkInDate,
      checkOutDate: later,
    });
    expect(assertStayRateRestrictions).toHaveBeenCalledWith(
      expect.objectContaining({
        onlyNights: ['2026-12-24', '2026-12-25'],
        enforceArrival: false,
        enforceDeparture: true,
        enforceLength: false,
      }),
    );
  });

  it('updates an existing guest row in place and creates only a new companion', async () => {
    await patchReservationFull('stay-1', {
      checkInDate,
      checkOutDate,
      paxGuests: [
        { id: 'row-1', guestId: 'g1', firstName: 'Ali', lastName: 'Mammadov', isPrimary: true },
        { firstName: 'Leyla', lastName: 'Aliyeva' },
      ],
    });
    expect(prisma.reservationGuest.deleteMany).not.toHaveBeenCalled();
    expect(prisma.reservationGuest.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'row-1' } }),
    );
    expect(prisma.reservationGuest.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ firstName: 'Leyla', lastName: 'Aliyeva' }),
      }),
    );
    const updateIds = prisma.reservation.update.mock.calls.map(
      (call) => (call[0] as { data: { checkOutDate?: Date } }).data.checkOutDate,
    );
    expect(updateIds.every((value) => value == null || value.getTime() === checkOutDate.getTime())).toBe(true);
  });

  it('deletes only the guest row removed from the party', async () => {
    current = stay({
      paxGuests: [
        { id: 'row-1', guestId: 'g1', firstName: 'Ali', lastName: 'Mammadov', isPrimary: true, medicalPackageCode: null },
        { id: 'row-2', guestId: 'g2', firstName: 'Leyla', lastName: 'Aliyeva', isPrimary: false, medicalPackageCode: null },
      ],
      adults: 2,
    });
    await patchReservationFull('stay-1', {
      checkInDate,
      checkOutDate,
      adults: 1,
      paxGuests: [{ id: 'row-1', guestId: 'g1', firstName: 'Ali', lastName: 'Mammadov', isPrimary: true }],
    });
    expect(prisma.reservationGuest.deleteMany).toHaveBeenCalledWith({
      where: { reservationId: 'stay-1', id: { in: ['row-2'] } },
    });
    expect(prisma.reservationGuest.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'row-1' } }),
    );
  });

  it('saves a note when guest names are still incomplete and the door did not change', async () => {
    current = stay({
      guest: { id: 'g1', fullName: 'TBA', firstName: 'TBA', lastName: '', sex: null },
      paxGuests: [{ id: 'row-1', guestId: null, firstName: '', lastName: '', isPrimary: true, medicalPackageCode: null }],
    });
    await patchReservationFull('stay-1', {
      checkInDate,
      checkOutDate,
      notes: { GENERAL: 'callback number' },
    });
    expect(prisma.reservation.update).toHaveBeenCalled();
    expect(prisma.reservationNote.upsert).toHaveBeenCalled();
  });

  it('still refuses a door change while guest names are incomplete', async () => {
    current = stay({
      status: 'CONFIRMED',
      guest: { id: 'g1', fullName: 'TBA', firstName: 'TBA', lastName: '', sex: null },
      paxGuests: [{ id: 'row-1', guestId: null, firstName: '', lastName: '', isPrimary: true, medicalPackageCode: null }],
      checkInDate: new Date('2026-12-20T10:00:00.000Z'),
    });
    prisma.room.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => {
      if (where.id === 'room-512') {
        return { ...door, id: 'room-512', roomNumber: '512' };
      }
      return door;
    });
    await expect(
      patchReservationFull('stay-1', {
        roomId: 'room-512',
        checkInDate: current.checkInDate,
        checkOutDate,
      }),
    ).rejects.toThrow('Guest names incomplete — fill real names before assign');
    expect(prisma.reservation.update).not.toHaveBeenCalled();
  });
});

describe('listNamedGuestOverlaps draft party', () => {
  it('warns for a guest who is only on the unsaved form', async () => {
    prisma.reservation.findUnique.mockResolvedValue({
      id: 'stay-1',
      guestId: 'g1',
      adults: 1,
      checkInDate,
      checkOutDate,
      guest: { fullName: 'Ali Mammadov' },
      paxGuests: [{ guestId: 'g1', firstName: 'Ali', lastName: 'Mammadov' }],
      room: { roomNumber: '711' },
    });
    prisma.reservation.findFirst.mockImplementation(async ({ where }: { where: { OR?: Array<{ guestId?: string }> } }) => {
      const guestId = where.OR?.find((row) => row.guestId)?.guestId;
      if (guestId !== 'g-new') return null;
      return {
        id: 'stay-other',
        guestId: 'g-new',
        adults: 1,
        checkInDate,
        checkOutDate,
        guest: { fullName: 'Leyla Aliyeva' },
        room: { roomNumber: '512' },
        paxGuests: [{ guestId: 'g-new', firstName: 'Leyla', lastName: 'Aliyeva' }],
      };
    });
    const saved = await listNamedGuestOverlaps('stay-1');
    const draft = await listNamedGuestOverlaps('stay-1', {
      guestId: 'g1',
      guestFullName: 'Ali Mammadov',
      adults: 2,
      checkIn: checkInDate,
      checkOut: checkOutDate,
      pax: [
        { guestId: 'g1', firstName: 'Ali', lastName: 'Mammadov' },
        { guestId: 'g-new', firstName: 'Leyla', lastName: 'Aliyeva' },
      ],
    });
    expect(saved).toEqual([]);
    expect(draft).toEqual(
      expect.arrayContaining([expect.objectContaining({ guestId: 'g-new', roomNumber: '512' })]),
    );
  });
});
