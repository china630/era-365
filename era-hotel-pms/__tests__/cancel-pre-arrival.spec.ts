jest.mock('@/lib/prisma', () => ({
  prisma: {
    reservation: { findUnique: jest.fn() },
    $transaction: jest.fn(),
  },
}));

import { prisma } from '@/lib/prisma';
import { cancelReservation, resolveCreateRoomPayer } from '@/lib/services/reservation.service';

const db = prisma as unknown as {
  reservation: { findUnique: jest.Mock };
  $transaction: jest.Mock;
};

describe('cancelReservation pre-arrival guard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each(['IN_HOUSE', 'CHECKED_OUT', 'CANCELLED', 'NO_SHOW'])(
    'rejects %s before any write',
    async (status) => {
      db.reservation.findUnique.mockResolvedValue({ id: 'r1', status, organizationId: 'org' });
      await expect(cancelReservation('r1', false, 'Guest request')).rejects.toThrow('CANCEL_NOT_PRE_ARRIVAL');
      expect(db.$transaction).not.toHaveBeenCalled();
    },
  );

  it('reaches the write for a confirmed stay', async () => {
    db.reservation.findUnique.mockResolvedValue({ id: 'r1', status: 'CONFIRMED', organizationId: 'org' });
    db.$transaction.mockRejectedValue(new Error('REACHED_WRITE'));
    await expect(cancelReservation('r1', false, 'Guest request')).rejects.toThrow('REACHED_WRITE');
  });
});

describe('resolveCreateRoomPayer', () => {
  it('keeps an explicit guest payer when a company is present and there is no contract', () => {
    expect(resolveCreateRoomPayer('GUEST', null, 'co')).toBe('GUEST');
  });

  it('defaults a company stay to the company payer only when the desk did not choose one', () => {
    expect(resolveCreateRoomPayer(undefined, null, 'co')).toBe('COMPANY');
    expect(resolveCreateRoomPayer(undefined, 'GUEST', 'co')).toBe('GUEST');
  });
});
