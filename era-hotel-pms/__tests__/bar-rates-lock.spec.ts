import { bulkUpsertBarRates, patchBarRate } from '@/lib/services/bar-rates.service';

const findFirst = jest.fn();
const findUnique = jest.fn();
const update = jest.fn();
const transaction = jest.fn();
const scheduleChannelAriPush = jest.fn();

jest.mock('@/lib/prisma', () => ({
  prisma: {
    ratePlan: { findFirst: (...args: unknown[]) => findFirst(...args) },
    ratePlanFindMany: {},
    roomTypeRate: {
      findUnique: (...args: unknown[]) => findUnique(...args),
      update: (...args: unknown[]) => update(...args),
      upsert: jest.fn(),
    },
    $transaction: (...args: unknown[]) => transaction(...args),
  },
}));

jest.mock('@/lib/channel/channel-ari-hooks', () => ({
  inclusiveRateWindow: (from: Date, to: Date) => ({ from, to }),
  scheduleChannelAriPush: (...args: unknown[]) => scheduleChannelAriPush(...args),
}));

describe('BAR manual lock and validation', () => {
  beforeEach(() => {
    findFirst.mockReset();
    findUnique.mockReset();
    update.mockReset();
    transaction.mockReset();
    scheduleChannelAriPush.mockReset();
    findFirst.mockResolvedValue({ id: 'bar-plan' });
  });

  it('rejects a negative amount, an inverted range, and a range over 366 days', async () => {
    const from = new Date('2026-01-01T00:00:00.000Z');
    const to = new Date('2026-01-03T00:00:00.000Z');
    await expect(
      bulkUpsertBarRates({
        ratePlanId: 'bar-plan',
        roomTypeId: 'rt-1',
        from,
        to,
        amount: -1,
      }),
    ).rejects.toThrow(/amount must be >= 0/);
    await expect(
      bulkUpsertBarRates({
        ratePlanId: 'bar-plan',
        roomTypeId: 'rt-1',
        from: to,
        to: from,
        amount: 10,
      }),
    ).rejects.toThrow(/date range is invalid/);
    await expect(
      bulkUpsertBarRates({
        ratePlanId: 'bar-plan',
        roomTypeId: 'rt-1',
        from: new Date('2026-01-01T00:00:00.000Z'),
        to: new Date('2027-06-01T00:00:00.000Z'),
        amount: 10,
      }),
    ).rejects.toThrow(/exceeds 366/);
  });

  it('stamps lockedAt on bulk and patch and schedules ARI', async () => {
    transaction.mockImplementation(async (ops: Promise<unknown>[]) => Promise.all(ops));
    const { prisma } = await import('@/lib/prisma');
    (prisma.roomTypeRate.upsert as jest.Mock).mockReturnValue(Promise.resolve({ id: 'cell' }));

    const result = await bulkUpsertBarRates({
      ratePlanId: 'bar-plan',
      roomTypeId: 'rt-1',
      from: new Date('2026-04-01T00:00:00.000Z'),
      to: new Date('2026-04-02T00:00:00.000Z'),
      amount: 90,
    });
    expect(result.upserted).toBe(2);
    const upsertArg = (prisma.roomTypeRate.upsert as jest.Mock).mock.calls[0][0];
    expect(upsertArg.create.lockedAt).toBeInstanceOf(Date);
    expect(upsertArg.create.source).toBe('MANUAL');
    expect(upsertArg.update.lockedAt).toBeInstanceOf(Date);
    expect(scheduleChannelAriPush).toHaveBeenCalledWith(
      expect.objectContaining({ roomTypeIds: ['rt-1'] }),
    );

    findUnique.mockResolvedValueOnce({
      id: 'cell-1',
      date: new Date('2026-04-01T00:00:00.000Z'),
      roomTypeId: 'rt-1',
    });
    update.mockResolvedValueOnce({ id: 'cell-1' });
    await patchBarRate('cell-1', 95);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ source: 'MANUAL', lockedAt: expect.any(Date) }),
      }),
    );
  });
});
