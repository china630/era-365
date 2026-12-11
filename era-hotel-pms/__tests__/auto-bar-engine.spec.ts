import { cleanAutoBarBase, previewAutoBar, applyAutoBar } from '@/lib/services/auto-bar-engine.service';

const findFirst = jest.fn();
const findMany = jest.fn();
const findUnique = jest.fn();
const upsert = jest.fn();

jest.mock('@/lib/prisma', () => ({
  prisma: {
    ratePlan: { findFirst: (...args: unknown[]) => findFirst(...args) },
    roomType: { findMany: (...args: unknown[]) => findMany(...args) },
    roomTypeRate: {
      findMany: (...args: unknown[]) => findMany(...args),
      findUnique: (...args: unknown[]) => findUnique(...args),
      upsert: (...args: unknown[]) => upsert(...args),
    },
  },
}));

jest.mock('@era/satellite-kit', () => ({
  warmCalendarYear: jest.fn(async () => undefined),
  getCalendarDaysRange: jest.fn(async () => [{ date: '2026-06-06', dayType: 'weekend' }]),
}));

const scheduleChannelAriPush = jest.fn();
jest.mock('@/lib/channel/channel-ari-hooks', () => ({
  inclusiveRateWindow: (from: Date, to: Date) => ({ from, to }),
  scheduleChannelAriPush: (...args: unknown[]) => scheduleChannelAriPush(...args),
}));

describe('auto-bar clean base', () => {
  it('does not treat an AUTO cell as the base', () => {
    expect(
      cleanAutoBarBase({
        cellSource: 'AUTO',
        cellAmount: 150,
        planPrice: 100,
      }),
    ).toBe(100);
    expect(
      cleanAutoBarBase({
        cellSource: 'MANUAL',
        cellAmount: 80,
        planPrice: 100,
      }),
    ).toBe(80);
  });

  it('preview multiplies the plan price, not the previous AUTO amount', async () => {
    findFirst.mockResolvedValueOnce({ id: 'bar', pricePerNight: { toNumber: () => 100 } });
    findMany
      .mockResolvedValueOnce([{ id: 'rt-1', code: 'STD' }])
      .mockResolvedValueOnce([
        {
          roomTypeId: 'rt-1',
          date: new Date('2026-06-06T00:00:00.000Z'),
          amount: { toNumber: () => 150 },
          source: 'AUTO',
        },
      ]);

    const preview = await previewAutoBar({
      from: new Date('2026-06-06T00:00:00.000Z'),
      to: new Date('2026-06-06T00:00:00.000Z'),
    });
    expect(preview.rows[0].baseAmount).toBe(100);
    expect(preview.rows[0].projectedAmount).toBe(150);
  });

  it('apply skips locked and non-AUTO rows and pushes ARI after an AUTO write', async () => {
    findFirst.mockResolvedValue({ id: 'bar', pricePerNight: { toNumber: () => 100 } });
    findMany
      .mockResolvedValueOnce([{ id: 'rt-1', code: 'STD' }])
      .mockResolvedValueOnce([]);
    findUnique.mockResolvedValueOnce({ source: 'MANUAL', lockedAt: new Date('2026-01-01') });

    const skipped = await applyAutoBar({
      from: new Date('2026-06-06T00:00:00.000Z'),
      to: new Date('2026-06-06T00:00:00.000Z'),
    });
    expect(skipped).toEqual({ upserted: 0, skippedManual: 1 });
    expect(upsert).not.toHaveBeenCalled();

    findMany
      .mockResolvedValueOnce([{ id: 'rt-1', code: 'STD' }])
      .mockResolvedValueOnce([]);
    findUnique.mockResolvedValueOnce(null);
    upsert.mockResolvedValueOnce({ id: 'rate-1' });

    const applied = await applyAutoBar({
      from: new Date('2026-06-06T00:00:00.000Z'),
      to: new Date('2026-06-06T00:00:00.000Z'),
    });
    expect(applied.upserted).toBe(1);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ source: 'AUTO' }),
      }),
    );
    expect(scheduleChannelAriPush).toHaveBeenCalled();
  });
});
