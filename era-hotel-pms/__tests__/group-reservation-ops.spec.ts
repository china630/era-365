import {
  applyGroupDates,
  cancelGroupReservations,
  previewGroupDates,
  updateGroupSharedMetadata,
} from '@/lib/services/group-reservation-ops.service';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    reservationGroup: { findUnique: jest.fn(), update: jest.fn() },
    reservation: { update: jest.fn() },
    guest: { findUnique: jest.fn() },
    folio: { findFirst: jest.fn() },
    $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => {
      const { prisma: db } = jest.requireMock('@/lib/prisma') as { prisma: unknown };
      return fn(db);
    }),
  },
}));

jest.mock('@/lib/services/reservation-full.service', () => ({
  patchReservationFull: jest.fn(),
}));

jest.mock('@/lib/services/reservation.service', () => ({
  cancelReservation: jest.fn(),
}));

jest.mock('@/lib/services/share-assignment.service', () => ({
  assertShareInventory: jest.fn(),
  assertRoomShareAssignable: jest.fn(),
  reservationIsOta: jest.fn().mockResolvedValue(false),
}));

const { prisma } = jest.requireMock('@/lib/prisma') as {
  prisma: {
    reservationGroup: { findUnique: jest.Mock; update: jest.Mock };
    reservation: { update: jest.Mock };
    guest: { findUnique: jest.Mock };
    folio: { findFirst: jest.Mock };
  };
};
const { patchReservationFull } = jest.requireMock('@/lib/services/reservation-full.service') as {
  patchReservationFull: jest.Mock;
};
const { cancelReservation } = jest.requireMock('@/lib/services/reservation.service') as {
  cancelReservation: jest.Mock;
};
const { assertShareInventory } = jest.requireMock('@/lib/services/share-assignment.service') as {
  assertShareInventory: jest.Mock;
};

function stay(partial: Record<string, unknown>) {
  return {
    id: 'r1',
    status: 'CONFIRMED',
    checkInDate: new Date('2026-12-20T10:00:00.000Z'),
    checkOutDate: new Date('2026-12-25T08:00:00.000Z'),
    roomId: 'room-1',
    roomTypeId: 'rt-1',
    shareEligible: false,
    shareGender: null,
    adults: 1,
    agencyId: null,
    companyId: null,
    booker: null,
    bookerGuestId: null,
    guest: { fullName: 'Ada', sex: null },
    room: { roomNumber: '101' },
    ...partial,
  };
}

describe('group reservation ops', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    patchReservationFull.mockResolvedValue({});
    cancelReservation.mockResolvedValue({});
    assertShareInventory.mockResolvedValue(undefined);
    prisma.reservationGroup.update.mockResolvedValue({ id: 'g1', code: 'GRP', name: 'Spring', notes: null });
    prisma.reservation.update.mockResolvedValue({});
    prisma.folio.findFirst.mockResolvedValue(null);
  });

  it('previews a later departure and skips a checked-out room', async () => {
    prisma.reservationGroup.findUnique.mockResolvedValue({
      id: 'g1',
      reservations: [stay({}), stay({ id: 'r2', status: 'CHECKED_OUT', room: { roomNumber: '102' } })],
    });
    const result = await previewGroupDates('g1', { checkOutDate: new Date('2026-12-28T08:00:00.000Z') });
    expect(result.updated.map((row) => row.reservationId)).toEqual(['r1']);
    expect(result.skipped.map((row) => row.reason)).toEqual(['CHECKED_OUT']);
    expect(patchReservationFull).not.toHaveBeenCalled();
  });

  it('applies dates through the stay patch and records an availability skip', async () => {
    assertShareInventory.mockRejectedValueOnce(new Error('TYPE_CAP'));
    prisma.reservationGroup.findUnique.mockResolvedValue({
      id: 'g1',
      reservations: [stay({ id: 'full' }), stay({ id: 'free', roomId: null, room: { roomNumber: '102' } })],
    });
    const result = await applyGroupDates('g1', { checkOutDate: new Date('2026-12-28T08:00:00.000Z') });
    expect(result.skipped.find((row) => row.reservationId === 'full')?.reason).toBe('AVAILABILITY');
    expect(patchReservationFull).toHaveBeenCalledTimes(1);
    expect(patchReservationFull.mock.calls[0][0]).toBe('free');
    expect(prisma.reservationGroup.update).toHaveBeenCalled();
  });

  it('does not move an in-house arrival', async () => {
    prisma.reservationGroup.findUnique.mockResolvedValue({
      id: 'g1',
      reservations: [stay({ status: 'IN_HOUSE', checkInDate: new Date('2026-12-10T10:00:00.000Z') })],
    });
    const result = await applyGroupDates('g1', { checkInDate: new Date('2026-12-12T10:00:00.000Z') });
    expect(result.updated).toHaveLength(0);
    expect(result.skipped[0]?.reason).toBe('IN_HOUSE_CHECKIN_LOCKED');
    expect(patchReservationFull).not.toHaveBeenCalled();
  });

  it('limits a cancel to the checked rooms and skips a closed one', async () => {
    prisma.reservationGroup.findUnique.mockResolvedValue({
      id: 'g1',
      reservations: [
        stay({ id: 'a' }),
        stay({ id: 'b', status: 'CHECKED_OUT' }),
        stay({ id: 'c' }),
      ],
    });
    const result = await cancelGroupReservations('g1', 'Guest request', undefined, ['a', 'b']);
    expect(cancelReservation).toHaveBeenCalledTimes(1);
    expect(cancelReservation).toHaveBeenCalledWith('a', false, 'Guest request', undefined);
    expect(result.skipped.map((row) => row.reservationId)).toEqual(['b']);
    expect(result.notSelected).toBe(1);
  });

  it('refuses a cancel without a reason', async () => {
    await expect(cancelGroupReservations('g1', '  ')).rejects.toThrow('CANCEL_REASON_REQUIRED');
  });

  it('updates shared metadata on open rooms and skips a company folio that already has lines', async () => {
    prisma.guest.findUnique.mockResolvedValue({ id: 'guest-1', fullName: 'Booker One' });
    prisma.folio.findFirst.mockImplementation(async ({ where }: { where: { reservationId: string; type: string } }) => {
      if (where.reservationId === 'busy' && where.type === 'COMPANY') {
        return { charges: [{ id: 'c1' }], payments: [] };
      }
      return null;
    });
    prisma.reservationGroup.findUnique.mockResolvedValue({
      id: 'g1',
      reservations: [
        stay({ id: 'open', companyId: 'old-co' }),
        stay({ id: 'busy', companyId: 'old-co' }),
        stay({ id: 'left', status: 'CHECKED_OUT' }),
      ],
    });
    const result = await updateGroupSharedMetadata('g1', {
      name: 'Spring conference',
      notes: 'Arrive together',
      agencyId: null,
      companyId: 'new-co',
      bookerGuestId: 'guest-1',
    });
    expect(result.skipped.map((row) => row.reason).sort()).toEqual(['CLOSED', 'COMPANY_FOLIO_HAS_LINES']);
    expect(prisma.reservation.update).toHaveBeenCalledTimes(1);
    expect(prisma.reservation.update).toHaveBeenCalledWith({
      where: { id: 'open' },
      data: {
        company: { connect: { id: 'new-co' } },
        bookerGuest: { connect: { id: 'guest-1' } },
        booker: 'Booker One',
      },
    });
    expect(prisma.reservationGroup.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ name: 'Spring conference', notes: 'Arrive together' }),
      }),
    );
  });
});
