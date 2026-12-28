import { coalesceAdjacentPlanSlices, roomPlanSpans } from '@/lib/services/room-plan-spans';

const dayKey = (date: Date) => {
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${date.getUTCFullYear()}-${month}-${day}`;
};

describe('roomPlanSpans', () => {
  it('paints the head on the door it left and the tail on the new door', () => {
    const headFrom = new Date('2026-10-01T12:00:00.000Z');
    const split = new Date('2026-10-05T12:00:00.000Z');
    const checkOut = new Date('2026-10-15T12:00:00.000Z');
    const { placed, unplaced } = roomPlanSpans({
      reservationId: 'stay-1',
      roomId: 'deluxe',
      checkIn: headFrom,
      checkOut,
      slices: [
        { id: 'head', fromDate: headFrom, toDate: split, roomId: null },
        { id: 'tail', fromDate: split, toDate: checkOut, roomId: 'deluxe' },
      ],
      changes: [{ fromRoomId: 'standard', effectiveAt: split }],
      dayKey,
    });
    expect(unplaced).toEqual([]);
    expect(placed.map((span) => [span.roomId, span.key])).toEqual([
      ['standard', 'stay-1:head'],
      ['deluxe', 'stay-1:tail'],
    ]);
  });

  it('paints one bar when two touch segments share the same door', () => {
    const checkIn = new Date('2026-12-26T08:00:00.000Z');
    const split = new Date('2026-12-27T08:00:00.000Z');
    const checkOut = new Date('2026-12-29T08:00:00.000Z');
    const { placed } = roomPlanSpans({
      reservationId: 'stay-304',
      roomId: 'room-304',
      checkIn,
      checkOut,
      slices: [
        { id: 'a', fromDate: checkIn, toDate: split, roomId: 'room-304' },
        { id: 'b', fromDate: split, toDate: checkOut, roomId: 'room-304' },
      ],
      changes: [],
      dayKey,
    });
    expect(placed).toHaveLength(1);
    expect(placed[0]).toMatchObject({ roomId: 'room-304', key: 'stay-304:a' });
    expect(dayKey(placed[0]!.to)).toBe('2026-12-29');
  });
});

describe('coalesceAdjacentPlanSlices', () => {
  const dayKey = (date: Date) => {
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');
    return `${date.getUTCFullYear()}-${month}-${day}`;
  };

  it('merges touch slices on one door only', () => {
    const merged = coalesceAdjacentPlanSlices(
      [
        {
          id: 'a',
          fromDate: new Date('2026-12-26T08:00:00.000Z'),
          toDate: new Date('2026-12-27T08:00:00.000Z'),
          roomId: 'r1',
        },
        {
          id: 'b',
          fromDate: new Date('2026-12-27T08:00:00.000Z'),
          toDate: new Date('2026-12-29T08:00:00.000Z'),
          roomId: 'r1',
        },
        {
          id: 'c',
          fromDate: new Date('2026-12-27T08:00:00.000Z'),
          toDate: new Date('2026-12-29T08:00:00.000Z'),
          roomId: 'r2',
        },
      ],
      dayKey,
    );
    expect(merged).toHaveLength(2);
    expect(dayKey(merged[0]!.toDate)).toBe('2026-12-29');
    expect(merged[0]!.roomId).toBe('r1');
    expect(merged[1]!.roomId).toBe('r2');
  });

  it('does not merge same door when rate plans differ', () => {
    const merged = coalesceAdjacentPlanSlices(
      [
        {
          id: 'a',
          fromDate: new Date('2026-12-26T08:00:00.000Z'),
          toDate: new Date('2026-12-27T08:00:00.000Z'),
          roomId: 'r1',
          roomTypeId: 't1',
          ratePlanId: 'medical',
        },
        {
          id: 'b',
          fromDate: new Date('2026-12-27T08:00:00.000Z'),
          toDate: new Date('2026-12-29T08:00:00.000Z'),
          roomId: 'r1',
          roomTypeId: 't1',
          ratePlanId: 'infotur',
        },
      ],
      dayKey,
    );
    expect(merged).toHaveLength(2);
  });
});
