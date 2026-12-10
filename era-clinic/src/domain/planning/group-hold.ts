/**
 * Group hold capacity. Pure: reception, online booking, and the sanatorium
 * autoplanner all call these helpers. Existing bookings are never moved.
 */
import { bakuDateKey, bakuHourMinute } from "@/lib/baku-day";

export type GroupHoldScope = "ALL_PROCEDURES" | "PROCEDURE_TYPES" | "RESOURCES";
export type GroupHoldMode = "FULL_BLOCK" | "RESERVE_N";
export type GroupHoldStatus = "DRAFT" | "ACTIVE" | "RELEASED";

export type GroupHoldWindow = { startMinute: number; endMinute: number };

export type GroupHoldView = {
  id: string;
  groupCode: string;
  dateFrom: string;
  dateTo: string;
  windows: GroupHoldWindow[];
  scope: GroupHoldScope;
  procedureTypeIds: string[];
  resourceIds: string[];
  mode: GroupHoldMode;
  reserveCount: number;
  autoReleaseHours: number | null;
  status: GroupHoldStatus;
};

export type HoldBooking = {
  id: string;
  startsAt: Date;
  endsAt: Date;
  procedureTypeId: string | null;
  resourceId: string | null;
  label: string;
};

export type GroupHoldMember = {
  key: string;
  displayName: string;
  globalPersonId?: string | null;
  patientRefId?: string | null;
  hotelReservationId?: string | null;
};

export type PlannedGroupSeat = {
  memberKey: string;
  displayName: string;
  globalPersonId: string | null;
  patientRefId: string | null;
  hotelReservationId: string | null;
  resourceId: string | null;
  procedureTypeId: string | null;
  startsAt: Date;
  endsAt: Date;
};

function minutesOf(d: Date): number {
  const hm = bakuHourMinute(d);
  return hm.hour * 60 + hm.minute;
}

function endMinutes(start: Date, end: Date): number {
  const startMin = minutesOf(start);
  let endMin = minutesOf(end);
  if (bakuDateKey(end) !== bakuDateKey(start) || endMin <= startMin) {
    endMin += 24 * 60;
  }
  return endMin;
}

export function windowsOverlap(
  slotStart: Date,
  slotEnd: Date,
  windows: GroupHoldWindow[],
): boolean {
  if (windows.length === 0) return false;
  const a0 = minutesOf(slotStart);
  const a1 = endMinutes(slotStart, slotEnd);
  return windows.some((w) => a0 < w.endMinute && w.startMinute < a1);
}

export function holdAppliesToSlot(
  hold: GroupHoldView,
  slotStart: Date,
  slotEnd: Date,
  procedureTypeId: string | null,
  resourceId: string | null,
  now: Date,
): boolean {
  if (hold.status !== "ACTIVE") return false;
  const ymd = bakuDateKey(slotStart);
  if (ymd < hold.dateFrom || ymd > hold.dateTo) return false;
  if (!windowsOverlap(slotStart, slotEnd, hold.windows)) return false;
  if (hold.autoReleaseHours != null) {
    const releaseAt = slotStart.getTime() - hold.autoReleaseHours * 3_600_000;
    if (now.getTime() >= releaseAt) return false;
  }
  if (hold.scope === "ALL_PROCEDURES") return true;
  if (hold.scope === "PROCEDURE_TYPES") {
    return Boolean(procedureTypeId && hold.procedureTypeIds.includes(procedureTypeId));
  }
  return Boolean(resourceId && hold.resourceIds.includes(resourceId));
}

/**
 * Seats a non-member may still book. Group members keep the physical capacity
 * (reserved seats stay theirs). Other groups' holds still apply.
 */
export function bookableCapacity(input: {
  holds: GroupHoldView[];
  slotStart: Date;
  slotEnd: Date;
  procedureTypeId: string | null;
  resourceId: string | null;
  capacity: number;
  bookerGroupCode: string | null;
  now: Date;
}): number {
  let cap = input.capacity;
  for (const hold of input.holds) {
    if (
      !holdAppliesToSlot(
        hold,
        input.slotStart,
        input.slotEnd,
        input.procedureTypeId,
        input.resourceId,
        input.now,
      )
    ) {
      continue;
    }
    if (input.bookerGroupCode && input.bookerGroupCode === hold.groupCode) continue;
    if (hold.mode === "FULL_BLOCK") cap = 0;
    else cap = Math.min(cap, Math.max(0, input.capacity - Math.max(0, hold.reserveCount)));
  }
  return cap;
}

export function publicSlotBlocked(input: {
  holds: GroupHoldView[];
  slotStart: Date;
  slotEnd: Date;
  procedureTypeId?: string | null;
  resourceId?: string | null;
  capacity?: number;
  bookerGroupCode?: string | null;
  now: Date;
}): boolean {
  const cap = bookableCapacity({
    holds: input.holds,
    slotStart: input.slotStart,
    slotEnd: input.slotEnd,
    procedureTypeId: input.procedureTypeId ?? null,
    resourceId: input.resourceId ?? null,
    capacity: input.capacity ?? 1,
    bookerGroupCode: input.bookerGroupCode ?? null,
    now: input.now,
  });
  return cap <= 0;
}

export function filterPublicSlots<
  T extends {
    scheduledAt: string;
    durationMinutes: number;
    procedureTypeId?: string | null;
    resourceId?: string | null;
  },
>(slots: T[], holds: GroupHoldView[], now: Date, capacity = 1): T[] {
  return slots.filter((slot) => {
    const start = new Date(slot.scheduledAt);
    const end = new Date(start.getTime() + slot.durationMinutes * 60_000);
    return !publicSlotBlocked({
      holds,
      slotStart: start,
      slotEnd: end,
      procedureTypeId: slot.procedureTypeId,
      resourceId: slot.resourceId,
      capacity,
      now,
    });
  });
}

/** Bookings already inside the hold. Reported, never moved. */
export function conflictingBookings(
  holds: GroupHoldView[],
  bookings: HoldBooking[],
  now: Date,
): Array<HoldBooking & { holdId: string; groupCode: string }> {
  const out: Array<HoldBooking & { holdId: string; groupCode: string }> = [];
  for (const booking of bookings) {
    for (const hold of holds) {
      if (
        holdAppliesToSlot(
          hold,
          booking.startsAt,
          booking.endsAt,
          booking.procedureTypeId,
          booking.resourceId,
          now,
        )
      ) {
        out.push({ ...booking, holdId: hold.id, groupCode: hold.groupCode });
        break;
      }
    }
  }
  return out;
}

/**
 * Day cell on the procedure-load heatmap. Selected procedure types hatch only
 * the rows of those types. Resource-scoped holds stay on the resource matrix.
 */
export function procedureDayHeld(
  holds: Array<{
    status?: GroupHoldStatus;
    dateFrom: string;
    dateTo: string;
    scope: GroupHoldScope;
    procedureTypeIds: string[];
  }>,
  ymd: string,
  procedureTypeId: string | null,
): boolean {
  return holds.some((hold) => {
    if (hold.status && hold.status !== "ACTIVE") return false;
    if (ymd < hold.dateFrom || ymd > hold.dateTo) return false;
    if (hold.scope === "ALL_PROCEDURES") return true;
    if (hold.scope === "PROCEDURE_TYPES") {
      return Boolean(procedureTypeId && hold.procedureTypeIds.includes(procedureTypeId));
    }
    return false;
  });
}

/** Asia/Baku bucket so the in-process timer runs once per window. */
export function autoReleaseSlotKey(now: Date, everyMinutes = 5): string {
  const hm = bakuHourMinute(now);
  const step = Math.max(1, everyMinutes);
  const bucket = Math.floor(hm.minute / step) * step;
  return `${bakuDateKey(now)}T${String(hm.hour).padStart(2, "0")}:${String(bucket).padStart(2, "0")}`;
}

export function holdDueForRelease(hold: GroupHoldView, now: Date): boolean {
  if (hold.status !== "ACTIVE" || hold.autoReleaseHours == null) return false;
  const first = hold.windows.slice().sort((a, b) => a.startMinute - b.startMinute)[0];
  if (!first) return false;
  const hh = String(Math.floor(first.startMinute / 60)).padStart(2, "0");
  const mm = String(first.startMinute % 60).padStart(2, "0");
  const start = new Date(`${hold.dateFrom}T${hh}:${mm}:00+04:00`);
  return now.getTime() >= start.getTime() - hold.autoReleaseHours * 3_600_000;
}

function addMinutes(d: Date, mins: number): Date {
  return new Date(d.getTime() + mins * 60_000);
}

function eachYmd(from: string, to: string): string[] {
  const days: string[] = [];
  let cursor = from;
  let guard = 0;
  while (cursor <= to && guard < 62) {
    days.push(cursor);
    const next = new Date(`${cursor}T00:00:00+04:00`);
    next.setTime(next.getTime() + 24 * 3_600_000);
    cursor = bakuDateKey(next);
    guard += 1;
  }
  return days;
}

/**
 * Seat group members into held capacity. Occupied seats are skipped.
 * Nothing already booked is moved.
 */
export function planGroupPlacements(input: {
  hold: GroupHoldView;
  members: GroupHoldMember[];
  resources: Array<{ id: string; capacity: number; procedureTypeId?: string | null }>;
  existing: Array<{ resourceId: string | null; startsAt: Date; endsAt: Date }>;
  slotMinutes: number;
  now: Date;
}): { placed: PlannedGroupSeat[]; skipped: Array<{ key: string; reason: string }> } {
  const resources =
    input.resources.length > 0
      ? input.resources
      : [
          {
            id: "*",
            capacity:
              input.hold.mode === "RESERVE_N"
                ? Math.max(1, input.hold.reserveCount)
                : Math.max(1, input.hold.reserveCount || input.members.length),
            procedureTypeId: null,
          },
        ];
  const used = input.existing.map((row) => ({ ...row }));
  const placed: PlannedGroupSeat[] = [];
  const skipped: Array<{ key: string; reason: string }> = [];

  const seats: Array<{
    resourceId: string | null;
    procedureTypeId: string | null;
    startsAt: Date;
    endsAt: Date;
    room: number;
  }> = [];
  for (const ymd of eachYmd(input.hold.dateFrom, input.hold.dateTo)) {
    for (const window of input.hold.windows) {
      for (let minute = window.startMinute; minute + input.slotMinutes <= window.endMinute; minute += input.slotMinutes) {
        const hh = String(Math.floor(minute / 60)).padStart(2, "0");
        const mm = String(minute % 60).padStart(2, "0");
        const startsAt = new Date(`${ymd}T${hh}:${mm}:00+04:00`);
        const endsAt = addMinutes(startsAt, input.slotMinutes);
        if (
          !holdAppliesToSlot(
            input.hold,
            startsAt,
            endsAt,
            input.hold.scope === "PROCEDURE_TYPES" ? input.hold.procedureTypeIds[0] ?? null : null,
            input.hold.scope === "RESOURCES" ? input.hold.resourceIds[0] ?? resources[0]?.id ?? null : resources[0]?.id ?? null,
            input.now,
          ) &&
          input.hold.scope !== "ALL_PROCEDURES"
        ) {
          continue;
        }
        if (input.hold.autoReleaseHours != null) {
          const releaseAt = startsAt.getTime() - input.hold.autoReleaseHours * 3_600_000;
          if (input.now.getTime() >= releaseAt) continue;
        }
        for (const resource of resources) {
          if (input.hold.scope === "RESOURCES" && !input.hold.resourceIds.includes(resource.id)) continue;
          const held =
            input.hold.mode === "FULL_BLOCK" ? resource.capacity : Math.min(resource.capacity, input.hold.reserveCount);
          for (let n = 0; n < held; n += 1) {
            seats.push({
              resourceId: resource.id === "*" ? null : resource.id,
              procedureTypeId: resource.procedureTypeId ?? null,
              startsAt,
              endsAt,
              room: n,
            });
          }
        }
      }
    }
  }

  function occupied(seat: (typeof seats)[number]): boolean {
    const same = used.filter(
      (row) =>
        (row.resourceId ?? null) === seat.resourceId &&
        row.startsAt < seat.endsAt &&
        row.endsAt > seat.startsAt,
    );
    return same.length > seat.room;
  }

  for (const member of input.members) {
    const seat = seats.find((row) => !occupied(row));
    if (!seat) {
      skipped.push({ key: member.key, reason: "NO_HELD_SEAT" });
      continue;
    }
    used.push({ resourceId: seat.resourceId, startsAt: seat.startsAt, endsAt: seat.endsAt });
    placed.push({
      memberKey: member.key,
      displayName: member.displayName,
      globalPersonId: member.globalPersonId ?? null,
      patientRefId: member.patientRefId ?? null,
      hotelReservationId: member.hotelReservationId ?? null,
      resourceId: seat.resourceId,
      procedureTypeId: seat.procedureTypeId,
      startsAt: seat.startsAt,
      endsAt: seat.endsAt,
    });
  }
  return { placed, skipped };
}
