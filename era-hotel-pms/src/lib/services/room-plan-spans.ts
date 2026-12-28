export type PlanSlice = {
  id: string;
  fromDate: Date;
  toDate: Date;
  roomId: string | null;
  roomTypeId?: string;
  ratePlanId?: string;
};

export type PlanRoomChange = {
  fromRoomId: string | null;
  effectiveAt: Date;
};

export type PlanSpan = {
  key: string;
  roomId: string;
  from: Date;
  to: Date;
};

/**
 * One painted bar per slice. A slice without a door keeps the room it left
 * when a later slice took the reservation's current door (room-change from-room
 * on the split date). Otherwise the reservation door is used when no sibling
 * slice already holds it.
 */
export function roomPlanSpans(input: {
  reservationId: string;
  roomId: string | null;
  checkIn: Date;
  checkOut: Date;
  slices: PlanSlice[];
  changes: PlanRoomChange[];
  dayKey: (date: Date) => string;
}): { placed: PlanSpan[]; unplaced: PlanSlice[] } {
  const slices = coalesceAdjacentPlanSlices(input.slices, input.dayKey);
  if (slices.length === 0) {
    return input.roomId
      ? {
          placed: [
            {
              key: input.reservationId,
              roomId: input.roomId,
              from: input.checkIn,
              to: input.checkOut,
            },
          ],
          unplaced: [],
        }
      : { placed: [], unplaced: [] };
  }

  const taken = new Set(slices.map((slice) => slice.roomId).filter((id): id is string => Boolean(id)));
  const placed: PlanSpan[] = [];
  const unplaced: PlanSlice[] = [];

  for (const slice of slices) {
    let roomId = slice.roomId;
    if (!roomId) {
      const split = input.changes.find(
        (change) =>
          Boolean(change.fromRoomId) &&
          !taken.has(change.fromRoomId as string) &&
          input.dayKey(change.effectiveAt) === input.dayKey(slice.toDate),
      );
      if (split?.fromRoomId) roomId = split.fromRoomId;
      else if (input.roomId && !taken.has(input.roomId)) roomId = input.roomId;
    }
    if (!roomId) {
      unplaced.push(slice);
      continue;
    }
    taken.add(roomId);
    placed.push({
      key: `${input.reservationId}:${slice.id}`,
      roomId,
      from: slice.fromDate,
      to: slice.toDate,
    });
  }

  return { placed, unplaced };
}

function planSlicesTouchMerge(last: PlanSlice, slice: PlanSlice, dayKey: (date: Date) => string): boolean {
  if (last.roomId == null || slice.roomId == null || last.roomId !== slice.roomId) return false;
  if (dayKey(last.toDate) !== dayKey(slice.fromDate)) return false;
  if (last.roomTypeId && slice.roomTypeId && last.roomTypeId !== slice.roomTypeId) return false;
  if (last.ratePlanId && slice.ratePlanId && last.ratePlanId !== slice.ratePlanId) return false;
  return true;
}

/** Same door + tariff touch segments collapse for plan paint (matches alignStaySlices). */
export function coalesceAdjacentPlanSlices(
  slices: PlanSlice[],
  dayKey: (date: Date) => string,
): PlanSlice[] {
  if (slices.length < 2) return slices;
  const sorted = [...slices].sort((a, b) => a.fromDate.getTime() - b.fromDate.getTime());
  const out: PlanSlice[] = [];
  for (const slice of sorted) {
    const last = out[out.length - 1];
    if (last && planSlicesTouchMerge(last, slice, dayKey)) {
      last.toDate = slice.toDate;
      continue;
    }
    out.push({ ...slice });
  }
  return out;
}
