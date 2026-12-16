import { evaluateStayRestrictions, datesMatchingWeekdays } from '@/lib/services/rate-restriction-core';
import {
  assertStayRateRestrictions,
  bulkUpsertRateRestrictions,
  StayRestrictionError,
} from '@/lib/services/rate-restrictions.service';
import { hashAriPayload, toChannexRestrictionValue } from '@/lib/channel/channel-ari-payload';

const findManyRooms = jest.fn();
const findManyPlans = jest.fn();
const findManyRates = jest.fn();
const upsert = jest.fn();
const transaction = jest.fn();
const scheduleChannelAriPush = jest.fn();

jest.mock('@/lib/prisma', () => ({
  prisma: {
    roomType: { findMany: (...args: unknown[]) => findManyRooms(...args) },
    ratePlan: { findMany: (...args: unknown[]) => findManyPlans(...args) },
    roomTypeRate: {
      findMany: (...args: unknown[]) => findManyRates(...args),
      upsert: (...args: unknown[]) => upsert(...args),
    },
    $transaction: (...args: unknown[]) => transaction(...args),
  },
}));

jest.mock('@/lib/channel/channel-ari-hooks', () => ({
  inclusiveRateWindow: (from: Date, to: Date) => ({ from, to }),
  scheduleChannelAriPush: (...args: unknown[]) => scheduleChannelAriPush(...args),
}));

const ROOM = '11111111-1111-4111-8111-111111111111';
const PLAN = '22222222-2222-4222-8222-222222222222';
const RATE = '445835fb-7956-42ac-9efc-3e6f331f0808';

function cell(date: string, patch: Partial<Parameters<typeof evaluateStayRestrictions>[0]['cells'][number]> = {}) {
  return {
    date,
    minStayArrival: null,
    minStayThrough: null,
    maxStay: null,
    closedToArrival: false,
    closedToDeparture: false,
    stopSell: false,
    ...patch,
  };
}

describe('stay restriction rules', () => {
  it('blocks stop-sell, CTA, CTD, min stay and max stay', () => {
    expect(
      evaluateStayRestrictions({
        checkIn: '2026-04-06',
        checkOut: '2026-04-08',
        cells: [cell('2026-04-07', { stopSell: true })],
      })?.code,
    ).toBe('RATE_STOP_SELL');
    expect(
      evaluateStayRestrictions({
        checkIn: '2026-04-06',
        checkOut: '2026-04-08',
        cells: [cell('2026-04-06', { closedToArrival: true })],
      })?.code,
    ).toBe('CLOSED_TO_ARRIVAL');
    expect(
      evaluateStayRestrictions({
        checkIn: '2026-04-06',
        checkOut: '2026-04-08',
        cells: [cell('2026-04-08', { closedToDeparture: true })],
      })?.code,
    ).toBe('CLOSED_TO_DEPARTURE');
    expect(
      evaluateStayRestrictions({
        checkIn: '2026-04-06',
        checkOut: '2026-04-08',
        cells: [cell('2026-04-06', { minStayArrival: 3 })],
      }),
    ).toMatchObject({ code: 'MIN_STAY', limit: 3, nights: 2 });
    expect(
      evaluateStayRestrictions({
        checkIn: '2026-04-06',
        checkOut: '2026-04-09',
        cells: [cell('2026-04-07', { minStayThrough: 4 })],
      })?.limit,
    ).toBe(4);
    expect(
      evaluateStayRestrictions({
        checkIn: '2026-04-06',
        checkOut: '2026-04-09',
        cells: [cell('2026-04-06', { maxStay: 2 })],
      }),
    ).toMatchObject({ code: 'MAX_STAY', limit: 2, nights: 3 });
  });

  it('keeps an open stay and filters weekdays', () => {
    expect(
      evaluateStayRestrictions({
        checkIn: '2026-04-06',
        checkOut: '2026-04-08',
        cells: [cell('2026-04-06', { minStayArrival: 2, maxStay: 4 })],
      }),
    ).toBeNull();
    const mondays = datesMatchingWeekdays('2026-04-06', '2026-04-12', [1]);
    expect(mondays).toEqual(['2026-04-06']);
  });
});

describe('restriction bulk edit', () => {
  beforeEach(() => {
    findManyRooms.mockReset();
    findManyPlans.mockReset();
    upsert.mockReset();
    transaction.mockReset();
    scheduleChannelAriPush.mockReset();
    findManyRooms.mockResolvedValue([{ id: ROOM }]);
    findManyPlans.mockResolvedValue([{ id: PLAN }]);
    upsert.mockReturnValue(Promise.resolve({ id: 'cell' }));
    transaction.mockImplementation(async (ops: Promise<unknown>[]) => Promise.all(ops));
  });

  it('writes only the chosen weekdays and queues ARI', async () => {
    const result = await bulkUpsertRateRestrictions({
      from: '2026-04-06',
      to: '2026-04-08',
      weekdays: [1],
      roomTypeIds: [ROOM],
      ratePlanIds: [PLAN],
      fields: { stopSell: true },
    });
    expect(result.updated).toBe(1);
    expect(upsert).toHaveBeenCalledTimes(1);
    const arg = upsert.mock.calls[0][0];
    expect(arg.create.stopSell).toBe(true);
    expect(arg.create.source).toBe('AUTO');
    expect(arg.update).toEqual({ stopSell: true });
    expect(scheduleChannelAriPush).toHaveBeenCalledWith(
      expect.objectContaining({ roomTypeIds: [ROOM] }),
    );
  });

  it('does not query rates when an admin override is set', async () => {
    findManyRates.mockImplementation(() => {
      throw new Error('should not load cells');
    });
    await expect(
      assertStayRateRestrictions({
        roomTypeId: ROOM,
        ratePlanId: PLAN,
        checkIn: new Date('2026-04-06T10:00:00.000Z'),
        checkOut: new Date('2026-04-08T08:00:00.000Z'),
        override: true,
      }),
    ).resolves.toBeUndefined();
  });

  it('ignores stop-sell on nights the save did not add', () => {
    const cells = [
      cell('2026-04-06', { stopSell: true }),
      cell('2026-04-07', { stopSell: false }),
    ];
    expect(
      evaluateStayRestrictions({
        checkIn: '2026-04-06',
        checkOut: '2026-04-08',
        cells,
        onlyNights: ['2026-04-07'],
        enforceArrival: false,
        enforceDeparture: false,
        enforceLength: false,
      }),
    ).toBeNull();
    expect(
      evaluateStayRestrictions({
        checkIn: '2026-04-06',
        checkOut: '2026-04-08',
        cells: [cell('2026-04-07', { stopSell: true })],
        onlyNights: ['2026-04-07'],
        enforceArrival: false,
        enforceDeparture: false,
        enforceLength: false,
      })?.code,
    ).toBe('RATE_STOP_SELL');
  });

  it('skips closed-to-arrival when the arrival day did not change', () => {
    expect(
      evaluateStayRestrictions({
        checkIn: '2026-04-06',
        checkOut: '2026-04-08',
        cells: [cell('2026-04-06', { closedToArrival: true, minStayArrival: 5 })],
        onlyNights: [],
        enforceArrival: false,
        enforceDeparture: false,
        enforceLength: false,
      }),
    ).toBeNull();
  });

  it('raises a coded error when the arrival night is closed', async () => {
    findManyRates.mockResolvedValue([
      {
        date: new Date('2026-04-06T00:00:00.000Z'),
        minStayArrival: null,
        minStayThrough: null,
        maxStay: null,
        closedToArrival: true,
        closedToDeparture: false,
        stopSell: false,
      },
    ]);
    await expect(
      assertStayRateRestrictions({
        roomTypeId: ROOM,
        ratePlanId: PLAN,
        checkIn: new Date('2026-04-06T10:00:00.000Z'),
        checkOut: new Date('2026-04-08T08:00:00.000Z'),
      }),
    ).rejects.toBeInstanceOf(StayRestrictionError);
  });
});

describe('Channex restriction payload', () => {
  it('sends rate and every restriction field', () => {
    const value = toChannexRestrictionValue('716305c4-561a-4561-a187-7f5b8aeb5920', {
      date: '2026-04-06',
      otaRoomCode: ROOM,
      otaRateCode: RATE,
      available: 0,
      price: 120,
      stopSell: true,
      minStayArrival: 2,
      minStayThrough: 3,
      maxStay: 7,
      closedToArrival: true,
      closedToDeparture: false,
    });
    expect(value).toEqual({
      property_id: '716305c4-561a-4561-a187-7f5b8aeb5920',
      rate_plan_id: RATE,
      date: '2026-04-06',
      rate: '120.00',
      min_stay_arrival: 2,
      min_stay_through: 3,
      max_stay: 7,
      closed_to_arrival: true,
      closed_to_departure: false,
      stop_sell: true,
    });
    const open = {
      date: '2026-04-06',
      otaRoomCode: ROOM,
      otaRateCode: RATE,
      available: 2,
    };
    const closed = { ...open, closedToArrival: true };
    expect(hashAriPayload('RESTRICTIONS', [open])).not.toBe(hashAriPayload('RESTRICTIONS', [closed]));
  });
});
