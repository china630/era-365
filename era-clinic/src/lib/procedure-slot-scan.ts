import {
  inPackageCodesOnBakuDay,
  packageBlockIsFull,
  packageBlockDayUseIsFull,
  packageDayIsFullForNewCode,
} from "@/domain/sanatorium/daily-package-cap";
import { allocationOccupiesCandidate } from "@/domain/procedure/resource-occupancy";
import type { TenantWorkHours } from "@/domain/settings/scheduling-settings";
import {
  addBakuDays,
  bakuDateKey,
  bakuDayBounds,
  bakuHourMinute,
  parseBakuDateTime,
} from "@/lib/baku-day";
import { validateProcedureCompatibilityRules } from "@/lib/procedure-compatibility.service";
import {
  evaluateRotationRules,
  type RotationContextSlot,
} from "@/lib/procedure-rotation.service";
import { bookableCapacity } from "@/domain/planning/group-hold";

export type PlacementFailureReason =
  | "no_cabin"
  | "cabin_sex"
  | "no_staff"
  | "staff_busy"
  | "cabin_busy"
  | "day_full"
  | "same_day"
  | "closed"
  | "lunch"
  | "cross_day"
  | "bath_rest"
  | "series_rhythm"
  | "week_full"
  | "past_checkout"
  | "checkout_noon"
  | "rule"
  | "patient_rest"
  | "rest_before_close"
  | "no_slot"
  | "outside_hours"
  | "past"
  | "not_scheduled"
  | "anamnesis"
  | "group_hold";

export type CourseSearchHm = { hour: number; minute: number };

export function courseHmMinutes(hm: CourseSearchHm): number {
  return hm.hour * 60 + hm.minute;
}

/** True when remembered Saxla clock is at or past civil close (e.g. 13:00 on a 09–13 Saturday). */
export function courseHmAtOrPastDayClose(courseHm: CourseSearchHm, win: DayHourWindow): boolean {
  return courseHmMinutes(courseHm) >= win.endHour * 60;
}

/**
 * Search cursor for a civil day. Remembered Saxla `courseHm` applies only on `startYmd`.
 * Later course days always open at `dayOpen` (still never before `now` on today).
 * When `startYmd` has `courseHm` at/after close and civil time is still before close, search
 * from `max(now, open)` today; only after close (or on a future day) return civil close to advance.
 */
export function courseDaySearchStart(
  ymd: string,
  startYmd: string,
  todayYmd: string,
  now: Date,
  win: DayHourWindow,
  courseHm: CourseSearchHm,
  slotMinutes: number,
): Date {
  const open = bakuWallTime(bakuDayBounds(ymd).start, win.startHour);
  const notBeforeToday = (preferred: Date): Date => {
    if (ymd !== todayYmd) return preferred.getTime() < open.getTime() ? open : preferred;
    const floor = now.getTime() > open.getTime() ? now : open;
    return preferred.getTime() < floor.getTime() ? floor : preferred;
  };

  if (ymd > startYmd) {
    return snapUpToSlot(notBeforeToday(open), slotMinutes);
  }
  if (ymd < startYmd) {
    return snapUpToSlot(notBeforeToday(open), slotMinutes);
  }

  if (courseHmAtOrPastDayClose(courseHm, win)) {
    const dayClose = bakuWallTime(bakuDayBounds(ymd).start, win.endHour, 0);
    if (ymd === todayYmd && now.getTime() < dayClose.getTime()) {
      return snapUpToSlot(notBeforeToday(open), slotMinutes);
    }
    return dayClose;
  }
  const courseMin = Math.max(courseHmMinutes(courseHm), win.startHour * 60);
  const hour = Math.floor(courseMin / 60);
  const minute = courseMin % 60;
  const preferred = bakuWallTime(bakuDayBounds(ymd).start, hour, minute);
  return snapUpToSlot(notBeforeToday(preferred), slotMinutes);
}

/** First pin day uses Saxla `now`; later pin days use the remembered course clock. */
export function pinSearchFrom(
  now: Date,
  pinYmd: string | undefined,
  typeDayStartHour: number,
  courseHm?: CourseSearchHm,
  todayYmd?: string,
  slotMinutes = 5,
  dayWindowByYmd?: Map<string, DayHourWindow>,
  courseStartYmd?: string,
): Date {
  if (!pinYmd) return now;
  const hm = courseHm ?? { hour: typeDayStartHour, minute: 0 };
  const win =
    dayWindowByYmd?.get(pinYmd) ?? { startHour: typeDayStartHour, endHour: 24 };
  const today = todayYmd ?? bakuDateKey(now);
  const startYmd = courseStartYmd ?? today;
  return courseDaySearchStart(pinYmd, startYmd, today, now, win, hm, slotMinutes);
}

/** Next working-hour start. 14:36 with a 17:00 close becomes 15:00. After the close, next morning. */
export function nextSearchStart(now: Date, dayStartHour: number, dayEndHour: number): Date {
  const { hour } = bakuHourMinute(now);
  let next = hour + 1;
  let ymd = bakuDateKey(now);
  if (next >= dayEndHour) {
    next = dayStartHour;
    ymd = addBakuDays(ymd, 1);
  }
  if (next < dayStartHour) next = dayStartHour;
  return parseBakuDateTime(ymd, `${String(next).padStart(2, "0")}:00`);
}

export type ScanStaff = {
  id: string;
  fullName: string;
  code: string;
  /** Duty-line home LOCATION; when set, only this cabin pairs with the person. */
  homeResourceId?: string | null;
};

export type ScanResource = {
  id: string;
  capacity: number;
  role: "LOCATION" | "EQUIPMENT";
};

export type ScanAllocation = {
  role: "LOCATION" | "EQUIPMENT" | "STAFF";
  resourceId: string | null;
  practitionerId: string | null;
  startsAt: Date;
  endsAt: Date;
  procedureOrderId: string;
  resourceGapMinutes: number;
  /** When set, SOFT type-load counts only same procedure type (matches roster reseat). */
  procedureTypeId?: string | null;
};

export type ScanPatientSlot = {
  code: string;
  bodyPart?: string | null;
  start: Date;
  end: Date;
  patientRestMinutes: number;
  inPackage: boolean;
  /** Package block whose daily cap this session spends. */
  quotaKey?: string;
  /** NO_SHOW blocks a second session the same day and does not create a rest gap. */
  countsForRest: boolean;
  /**
   * False = hold that is not seated (PROPOSED without a cabin). It must not
   * produce same_day. Unset means the row occupies the day (seated, or a fixture).
   */
  occupiesSameDay?: boolean;
  /** Seated paid extra counts toward the block cap. */
  holdsGuestDay?: boolean;
};

type ScanRule = {
  kind: string;
  beforeCode: string | null;
  afterCode: string | null;
  minGapMinutes: number | null;
};

type ScanRotationRule = Parameters<typeof evaluateRotationRules>[0]["rules"][number];
type ScanCompatRule = Parameters<typeof validateProcedureCompatibilityRules>[0]["rules"][number];

export type DayHourWindow = { startHour: number; endHour: number };

export type ScanOrder = {
  id: string;
  organizationId: string;
  procedureCode: string;
  procedureName: string;
  bodyPart: string | null;
  inPackage: boolean;
  durationMin: number;
  dayEndHour: number;
  patientRestMinutes: number;
  resourceGapMinutes: number;
  afterLunchAllowed: boolean;
  beforeLunchAllowed: boolean;
  typeHours: TenantWorkHours;
  /**
   * Per-civil-day bookable hours from the working-time resolver.
   * When set, nextOpenSlot / evaluateCandidateSlot use this map instead of a single dayEndHour.
   */
  dayWindowByYmd?: Map<string, DayHourWindow>;
  physicalRole: "LOCATION" | "EQUIPMENT";
  resources: ScanResource[];
  staffMode: "HARD" | "SOFT";
  procedureTypeId: string;
  /** When set, only this Baku day is legal. Leaving the day is a miss. */
  pinYmd?: string;
  /** Package block for the daily distinct-SKU cap. */
  quotaKey?: string;
  /** Null = this block has no daily cap. Unset = caller still uses packageCap. */
  dailyCap?: number | null;
  /** DAILY_RATE: max units of this block per Asia/Baku day. */
  dailyUseCap?: number | null;
  /** Paid extra shares the package block cap without burning quota. */
  shareGuestDayCap?: boolean;
  /** When set, only this practitioner may take the session. */
  preferredStaffId?: string | null;
  /** Group code lets this order use seats reserved for that hold. */
  groupCode?: string | null;
  preferredStaffName?: string | null;
};

export type PlannedPlacement = {
  orderId: string;
  organizationId: string;
  procedureCode: string;
  procedureName: string;
  bodyPart: string | null;
  slotStart: Date;
  slotEnd: Date;
  resourceId: string;
  physicalRole: "LOCATION" | "EQUIPMENT";
  staffId: string;
  patientRestMinutes: number;
  inPackage: boolean;
  resourceGapMinutes: number;
  /** Civil days skipped before this seat (search started earlier). */
  skippedDays?: PlacementDayVerdict[];
};

export type PlacementBlockCounts = {
  day_full: number;
  same_day: number;
  no_staff: number;
  closed: number;
  cabin_busy: number;
  staff_busy: number;
  rule: number;
  patient_rest: number;
  lunch: number;
  rest_before_close: number;
  outside_hours: number;
};

/** One civil day's verdict. Cabin/staff free windows are Baku `HH:MM–HH:MM` ranges on that ymd. */
export type PlacementDayVerdict = {
  ymd: string;
  reason: PlacementFailureReason;
  /** Package block whose daily cap rejected the day. */
  block?: string;
  limit?: number;
  used?: number;
  /** Codes already seated in that block that day. */
  codes?: string[];
  /** At least one cabin could fit `durationMin` (capacity-only; staff/rules not checked). */
  cabinFree?: string[];
  /** At least one posted staff has no STAFF overlap for `durationMin`. */
  staffFree?: string[];
};

export type PlacementFailure = {
  orderId: string;
  procedureCode: string;
  procedureName: string;
  /** Legacy rollup for checkout-morning classification. Doctors read `days`. */
  reason: PlacementFailureReason;
  ymd?: string;
  /** Every civil day this search checked, each with its own verdict. */
  days?: PlacementDayVerdict[];
  /** Named masseur who could not be seated. */
  staffName?: string;
  /** Baku clock the pin search started from, `YYYY-MM-DD HH:00`. */
  searchFrom?: string;
  counts?: PlacementBlockCounts;
  /** Scan loop iterations before miss. */
  attempts?: number;
  /** True when the attempt cap stopped the search (not day exhaustion). */
  hitAttemptCap?: boolean;
};

function addMinutes(d: Date, mins: number): Date {
  return new Date(d.getTime() + mins * 60_000);
}

function bakuWallTime(ref: Date, hour: number, minute = 0): Date {
  const hh = String(hour).padStart(2, "0");
  const mm = String(minute).padStart(2, "0");
  return parseBakuDateTime(bakuDateKey(ref), `${hh}:${mm}`);
}

function overlaps(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart < bEnd && bStart < aEnd;
}

function skipLunch(slot: Date, hours: TenantWorkHours): Date {
  const { hour: h } = bakuHourMinute(slot);
  if (h >= hours.lunchStartHour && h < hours.lunchEndHour) {
    return bakuWallTime(slot, hours.lunchEndHour);
  }
  return slot;
}

function avoidLunchOverlap(start: Date, durationMin: number, hours: TenantWorkHours): Date {
  const s = skipLunch(start, hours);
  const lunchStart = bakuWallTime(s, hours.lunchStartHour);
  const lunchEnd = bakuWallTime(s, hours.lunchEndHour);
  const end = new Date(s.getTime() + durationMin * 60_000);
  if (s.getTime() < lunchEnd.getTime() && end.getTime() > lunchStart.getTime()) {
    return bakuWallTime(s, hours.lunchEndHour);
  }
  return s;
}

function snapUpToSlot(cursor: Date, slotMinutes: number): Date {
  const step = Math.max(1, slotMinutes);
  const { hour, minute } = bakuHourMinute(cursor);
  const rem = minute % step;
  if (rem === 0) return bakuWallTime(cursor, hour, minute);
  const snapped = minute + (step - rem);
  if (snapped >= 60) {
    const nextHour = addMinutes(bakuWallTime(cursor, hour, 0), 60);
    const hm = bakuHourMinute(nextHour);
    return bakuWallTime(nextHour, hm.hour, 0);
  }
  return bakuWallTime(cursor, hour, snapped);
}

function windowForDay(
  order: Pick<ScanOrder, "typeHours" | "dayEndHour" | "dayWindowByYmd">,
  ymd: string,
): DayHourWindow {
  const mapped = order.dayWindowByYmd?.get(ymd);
  if (mapped) return mapped;
  return { startHour: order.typeHours.dayStartHour, endHour: order.dayEndHour };
}

function dayOpenCursor(
  nextYmd: string,
  order: Pick<ScanOrder, "typeHours" | "dayEndHour" | "dayWindowByYmd">,
  startYmd: string,
  todayYmd: string,
  now: Date,
  courseHm: CourseSearchHm,
  slotMinutes: number,
): Date {
  const nextWin = windowForDay(order, nextYmd);
  return courseDaySearchStart(nextYmd, startYmd, todayYmd, now, nextWin, courseHm, slotMinutes);
}

function nextOpenSlot(
  cursor: Date,
  order: Pick<ScanOrder, "typeHours" | "dayEndHour" | "dayWindowByYmd">,
  closed: Set<string>,
  horizonEndYmd: string,
  slotMinutes: number,
  noonCheckoutYmd: string | undefined,
  courseHm: CourseSearchHm | undefined,
  startYmd: string,
  todayYmd: string | undefined,
  scanNow: Date | undefined,
): Date | null {
  const hm = courseHm ?? { hour: order.typeHours.dayStartHour, minute: 0 };
  const today = todayYmd ?? bakuDateKey(cursor);
  const now = scanNow ?? cursor;
  const hours = order.typeHours;
  let d = snapUpToSlot(cursor, slotMinutes);
  for (let i = 0; i < 400; i++) {
    const ymd = bakuDateKey(d);
    if (ymd >= horizonEndYmd) return null;
    d = skipLunch(d, hours);
    const win = windowForDay(order, ymd);
    const endHour =
      noonCheckoutYmd && ymd === noonCheckoutYmd ? Math.min(win.endHour, 12) : win.endHour;
    if (bakuHourMinute(d).hour >= endHour) {
      const nextYmd = addBakuDays(ymd, 1);
      d = dayOpenCursor(nextYmd, order, startYmd, today, now, hm, slotMinutes);
      continue;
    }
    if (bakuHourMinute(d).hour < win.startHour) {
      d = courseDaySearchStart(ymd, startYmd, today, now, win, hm, slotMinutes);
    }
    if (closed.has(ymd)) {
      const nextYmd = addBakuDays(ymd, 1);
      d = dayOpenCursor(nextYmd, order, startYmd, today, now, hm, slotMinutes);
      continue;
    }
    return d;
  }
  return null;
}

function nextMorning(
  from: Date,
  order: Pick<ScanOrder, "typeHours" | "dayEndHour" | "dayWindowByYmd">,
  closed: Set<string>,
  horizonEndYmd: string,
  slotMinutes: number,
  noonCheckoutYmd: string | undefined,
  courseHm: CourseSearchHm | undefined,
  startYmd: string,
  todayYmd: string | undefined,
  scanNow: Date | undefined,
): Date | null {
  const nextYmd = addBakuDays(bakuDateKey(from), 1);
  const hm = courseHm ?? { hour: order.typeHours.dayStartHour, minute: 0 };
  const today = todayYmd ?? bakuDateKey(from);
  const now = scanNow ?? from;
  const d = dayOpenCursor(nextYmd, order, startYmd, today, now, hm, slotMinutes);
  return nextOpenSlot(
    d,
    order,
    closed,
    horizonEndYmd,
    slotMinutes,
    noonCheckoutYmd,
    hm,
    startYmd,
    today,
    now,
  );
}

function staffBusy(
  allocs: ScanAllocation[],
  practitionerId: string,
  startsAt: Date,
  endsAt: Date,
  excludeOrderId: string,
): number {
  let count = 0;
  for (const row of allocs) {
    if (row.role !== "STAFF" || row.practitionerId !== practitionerId) continue;
    if (row.procedureOrderId === excludeOrderId) continue;
    if (row.startsAt < endsAt && row.endsAt > startsAt) count++;
  }
  return count;
}

/**
 * SOFT type-load (in-pass + seed): seats of this procedure type only.
 * Matches planRosterStaffReassignment — Kişi/Qadın piles must not starve 4-chamber.
 */
function staffTypeLoad(
  allocs: ScanAllocation[],
  practitionerId: string,
  procedureTypeId: string | null | undefined,
  excludeOrderId: string,
): number {
  let count = 0;
  for (const row of allocs) {
    if (row.role !== "STAFF" || row.practitionerId !== practitionerId) continue;
    if (row.procedureOrderId === excludeOrderId) continue;
    if (procedureTypeId) {
      if (!row.procedureTypeId || row.procedureTypeId !== procedureTypeId) continue;
    }
    count++;
  }
  return count;
}

function resourceUsed(
  allocs: ScanAllocation[],
  resourceId: string,
  startsAt: Date,
  endsAt: Date,
  excludeOrderId: string,
): number {
  let count = 0;
  for (const row of allocs) {
    if (row.role !== "LOCATION" && row.role !== "EQUIPMENT") continue;
    if (row.resourceId !== resourceId) continue;
    if (row.procedureOrderId === excludeOrderId) continue;
    if (
      allocationOccupiesCandidate(
        row.startsAt,
        row.endsAt,
        row.resourceGapMinutes,
        startsAt,
        endsAt,
      )
    ) {
      count++;
    }
  }
  return count;
}

/** Occupancy split by cabin and person. A seat added during the scan joins the same maps. */
export function indexScanAllocations(allocs: ScanAllocation[]): {
  byResource: Map<string, ScanAllocation[]>;
  byStaff: Map<string, ScanAllocation[]>;
  add: (row: ScanAllocation) => void;
} {
  const byResource = new Map<string, ScanAllocation[]>();
  const byStaff = new Map<string, ScanAllocation[]>();
  const add = (row: ScanAllocation) => {
    if (row.resourceId && (row.role === "LOCATION" || row.role === "EQUIPMENT")) {
      const list = byResource.get(row.resourceId) ?? [];
      list.push(row);
      byResource.set(row.resourceId, list);
    }
    if (row.practitionerId && row.role === "STAFF") {
      const list = byStaff.get(row.practitionerId) ?? [];
      list.push(row);
      byStaff.set(row.practitionerId, list);
    }
  };
  for (const row of allocs) add(row);
  return { byResource, byStaff, add };
}

/**
 * Next grid time at which at least one cabin of this procedure is free.
 * The cabin stays busy until the occupying session ends plus that session's own gap.
 */
export function nextCabinGridTime(
  order: Pick<ScanOrder, "id" | "resources" | "durationMin" | "physicalRole">,
  slotStart: Date,
  allocations: ScanAllocation[],
  slotMinutes: number,
): Date | null {
  if (order.resources.length === 0) return null;
  const slotEnd = addMinutes(slotStart, order.durationMin);
  let earliest: Date | null = null;
  for (const resource of order.resources) {
    let busyUntil = slotStart;
    let blocked = false;
    for (const row of allocations) {
      if (row.role !== "LOCATION" && row.role !== "EQUIPMENT") continue;
      if (row.resourceId !== resource.id) continue;
      if (row.procedureOrderId === order.id) continue;
      if (
        !allocationOccupiesCandidate(
          row.startsAt,
          row.endsAt,
          row.resourceGapMinutes,
          slotStart,
          slotEnd,
        )
      ) {
        continue;
      }
      blocked = true;
      const occupiedEnd = new Date(
        row.endsAt.getTime() + Math.max(0, row.resourceGapMinutes) * 60_000,
      );
      if (occupiedEnd > busyUntil) busyUntil = occupiedEnd;
    }
    const opened = blocked ? snapUpToSlot(busyUntil, slotMinutes) : slotStart;
    const candidate =
      opened.getTime() <= slotStart.getTime() ? addMinutes(slotStart, slotMinutes) : opened;
    if (!earliest || candidate.getTime() < earliest.getTime()) earliest = candidate;
  }
  return earliest;
}

function cabinFree(
  allocs: ScanAllocation[],
  resource: ScanResource,
  startsAt: Date,
  endsAt: Date,
  orderId: string,
  byResource?: Map<string, ScanAllocation[]>,
): boolean {
  return (
    resourceUsed(
      byResource?.get(resource.id) ?? allocs,
      resource.id,
      startsAt,
      endsAt,
      orderId,
    ) < resource.capacity
  );
}

/**
 * Seat as a pair when the person has a home cabin; otherwise staff then first free cabin.
 * HARD exclusivity and home-cabin occupancy are both checked (cross-SKU busy nurse).
 * A cabin claimed as someone else's duty home is never offered to another person.
 * Never returns a cabin without staff (home mode and FIFO alike) — miss the whole seat.
 */
function pickStaffAndResource(
  people: ScanStaff[],
  cabinCandidates: ScanResource[],
  allocs: ScanAllocation[],
  startsAt: Date,
  endsAt: Date,
  orderId: string,
  mode: "HARD" | "SOFT",
  byStaff?: Map<string, ScanAllocation[]>,
  byResource?: Map<string, ScanAllocation[]>,
  /** LOCATION id → owner practitioner id (posted/preferred homes for this procedure×day). */
  homeOwnerByCabin?: Map<string, string>,
  procedureTypeId?: string | null,
): { staff: ScanStaff; resource: ScanResource } | null {
  const rowsFor = (personId: string) => byStaff?.get(personId) ?? allocs;
  if (people.length === 0 || cabinCandidates.length === 0) return null;

  const tryPerson = (person: ScanStaff): ScanResource | null => {
    if (mode === "HARD" && staffBusy(rowsFor(person.id), person.id, startsAt, endsAt, orderId) > 0) {
      return null;
    }
    const pool = person.homeResourceId
      ? cabinCandidates.filter((row) => row.id === person.homeResourceId)
      : cabinCandidates.filter((row) => {
          const owner = homeOwnerByCabin?.get(row.id);
          return !owner || owner === person.id;
        });
    if (pool.length === 0) return null;
    return (
      pool.find((row) => cabinFree(allocs, row, startsAt, endsAt, orderId, byResource)) ?? null
    );
  };

  if (mode === "SOFT") {
    let best: { staff: ScanStaff; resource: ScanResource } | null = null;
    let bestBusy = Number.POSITIVE_INFINITY;
    let bestType = Number.POSITIVE_INFINITY;
    for (const person of people) {
      const resource = tryPerson(person);
      if (!resource) continue;
      const rows = rowsFor(person.id);
      const busy = staffBusy(rows, person.id, startsAt, endsAt, orderId);
      const typeLoad = staffTypeLoad(rows, person.id, procedureTypeId, orderId);
      // Type-load first (shared SOFT pools), then concurrent overlap.
      if (typeLoad < bestType || (typeLoad === bestType && busy < bestBusy)) {
        best = { staff: person, resource };
        bestBusy = busy;
        bestType = typeLoad;
      }
    }
    return best;
  }

  for (const person of people) {
    const resource = tryPerson(person);
    if (resource) return { staff: person, resource };
  }
  return null;
}

function sameProcedureThatDay(slots: ScanPatientSlot[], code: string, day: Date): boolean {
  const key = bakuDateKey(day);
  return slots.some(
    (slot) =>
      slot.occupiesSameDay !== false &&
      slot.code === code &&
      bakuDateKey(slot.start) === key,
  );
}

/**
 * True when the candidate conflicts with an existing wall-clock rest slot.
 * Only the candidate is validated — pre-existing overlaps among other rows must
 * not poison every later seat that Baku day (OPEN day-bucket stamps used to).
 */
export function restGap(
  slots: ScanPatientSlot[],
  startAt: Date,
  endAt: Date,
  restAfter: number,
): boolean {
  const key = bakuDateKey(startAt);
  const existing = slots.filter(
    (slot) => slot.countsForRest && bakuDateKey(slot.start) === key,
  );
  for (const slot of existing) {
    if (startAt.getTime() < slot.end.getTime() && slot.start.getTime() < endAt.getTime()) {
      return true;
    }
    if (startAt.getTime() >= slot.end.getTime()) {
      const need = Math.max(0, slot.patientRestMinutes);
      if (need > 0 && startAt.getTime() - slot.end.getTime() < need * 60_000) return true;
    } else if (endAt.getTime() <= slot.start.getTime()) {
      const need = Math.max(0, restAfter);
      if (need > 0 && slot.start.getTime() - endAt.getTime() < need * 60_000) return true;
    }
  }
  return false;
}

/** True when mandatory guest rest after an existing slot leaves no time before civil day close. */
function guestRestExtendsPastDayClose(
  slots: ScanPatientSlot[],
  startAt: Date,
  durationMin: number,
  endLimitHour: number,
): boolean {
  const key = bakuDateKey(startAt);
  const dayClose = bakuWallTime(bakuDayBounds(key).start, endLimitHour);
  const existing = slots.filter(
    (slot) => slot.countsForRest && bakuDateKey(slot.start) === key,
  );
  for (const slot of existing) {
    const need = Math.max(0, slot.patientRestMinutes);
    if (need <= 0) continue;
    if (startAt.getTime() < slot.end.getTime()) continue;
    const earliestStart = new Date(slot.end.getTime() + need * 60_000);
    const candidateStart = new Date(Math.max(startAt.getTime(), earliestStart.getTime()));
    const candidateEnd = new Date(candidateStart.getTime() + durationMin * 60_000);
    if (earliestStart.getTime() >= dayClose.getTime() || candidateEnd.getTime() > dayClose.getTime()) {
      return true;
    }
  }
  return false;
}

export type CandidateSlotInput = {
  order: ScanOrder;
  slotStart: Date;
  slotEnd: Date;
  packageCap: number;
  closedYmds: Set<string>;
  noonCheckoutYmd?: string;
  staffByTypeAndYmd: Map<string, ScanStaff[]>;
  rules: ScanRule[];
  rotationRules: ScanRotationRule[];
  compatibilityRules: ScanCompatRule[];
  patientSlots: ScanPatientSlot[];
  rotationContext: RotationContextSlot[];
  allocations: ScanAllocation[];
  /** Cabin rows only. When set, cabin checks skip the full occupancy list. */
  allocationsByResource?: Map<string, ScanAllocation[]>;
  /** Staff rows only. When set, nurse checks skip the full occupancy list. */
  allocationsByStaff?: Map<string, ScanAllocation[]>;
  /** Manual move: this cabin only. Auto search leaves it unset. */
  requiredResourceId?: string | null;
  /** Reused across attempts on the same Baku day (scan hot path). */
  dayCapSlots?: DayCapSlotView[];
  /** Reused for packageDayIsFullForNewCode path. */
  inPackageSlots?: InPackageSlotView[];
  /** Active group holds. Empty skips the check (existing callers). */
  groupHolds?: import("@/domain/planning/group-hold").GroupHoldView[];
  /** Wall clock for auto-release. Defaults to the slot start (holds stay in force). */
  now?: Date;
};

export type CandidateSlotOk = {
  ok: true;
  resource: ScanResource;
  staff: ScanStaff;
};

export type CandidateSlotFail = {
  ok: false;
  reason: PlacementFailureReason;
  sawStaffPool: boolean;
};

/**
 * One legality check for a concrete minute + cabin.
 * Auto search advances after a miss. Manual PATCH must refuse — never snap.
 */
export function evaluateCandidateSlot(
  input: CandidateSlotInput,
): CandidateSlotOk | CandidateSlotFail {
  const { order, slotStart, slotEnd } = input;
  const ymd = bakuDateKey(slotStart);
  const fail = (reason: PlacementFailureReason, sawStaffPool = false): CandidateSlotFail => ({
    ok: false,
    reason,
    sawStaffPool,
  });

  if (input.closedYmds.has(ymd)) return fail("closed");
  if (order.pinYmd && ymd !== order.pinYmd) return fail("no_slot");

  const startHm = bakuHourMinute(slotStart);
  const win = windowForDay(order, ymd);
  if (startHm.hour < win.startHour) return fail("no_slot");
  const endLimit =
    input.noonCheckoutYmd && ymd === input.noonCheckoutYmd
      ? Math.min(win.endHour, 12)
      : win.endHour;
  const dayClose = bakuWallTime(bakuDayBounds(ymd).start, endLimit);
  if (bakuDateKey(slotEnd) !== ymd || slotEnd.getTime() > dayClose.getTime()) {
    return fail("no_slot");
  }
  if (startHm.hour >= order.typeHours.lunchStartHour && startHm.hour < order.typeHours.lunchEndHour) {
    return fail("lunch");
  }
  const lunchStart = bakuWallTime(slotStart, order.typeHours.lunchStartHour);
  const lunchEnd = bakuWallTime(slotStart, order.typeHours.lunchEndHour);
  if (slotStart.getTime() < lunchEnd.getTime() && slotEnd.getTime() > lunchStart.getTime()) {
    return fail("lunch");
  }
  if (!order.afterLunchAllowed && startHm.hour >= order.typeHours.lunchEndHour) return fail("lunch");
  if (!order.beforeLunchAllowed && startHm.hour < order.typeHours.lunchEndHour) return fail("lunch");

  if (sameProcedureThatDay(input.patientSlots, order.procedureCode, slotStart)) {
    return fail("same_day");
  }

  const shareCap = order.inPackage || order.shareGuestDayCap === true;
  const daySlots = input.dayCapSlots ?? buildDayCapSlotViews(input.patientSlots);
  if (shareCap && order.quotaKey && order.dailyUseCap != null) {
    if (
      packageBlockDayUseIsFull({
        slots: daySlots,
        day: slotStart,
        quotaKey: order.quotaKey,
        cap: order.dailyUseCap,
      })
    ) {
      return fail("day_full");
    }
  }
  if (shareCap && order.dailyCap !== null) {
    if (order.quotaKey && order.dailyCap != null) {
      if (
        packageBlockIsFull({
          slots: daySlots,
          day: slotStart,
          candidateCode: order.procedureCode,
          quotaKey: order.quotaKey,
          cap: order.dailyCap,
        })
      ) {
        return fail("day_full");
      }
    } else if (order.inPackage && order.dailyCap === undefined) {
      const inPkg = input.inPackageSlots ?? buildInPackageSlotViews(input.patientSlots);
      const codesOnDay = inPackageCodesOnBakuDay(inPkg, slotStart);
      if (packageDayIsFullForNewCode(codesOnDay, order.procedureCode, input.packageCap)) {
        return fail("day_full");
      }
    }
  }

  const rotation = evaluateRotationRules({
    candidateCode: order.procedureCode,
    bodyPart: order.bodyPart,
    day: slotStart,
    context: input.rotationContext,
    rules: input.rotationRules,
  });
  if (!rotation.ok) return fail("rule");

  const dayStaff = input.staffByTypeAndYmd.get(`${order.procedureTypeId}|${ymd}`) ?? [];
  /** Claimed homes for this procedure×day — exclusive to the owner. */
  const homeOwnerByCabin = new Map<string, string>();
  for (const person of dayStaff) {
    if (person.homeResourceId) homeOwnerByCabin.set(person.homeResourceId, person.id);
  }
  let pool = dayStaff;
  if (order.preferredStaffId) {
    pool = pool.filter((person) => person.id === order.preferredStaffId);
    if (pool.length === 0) return fail("no_staff");
  }
  if (pool.length === 0) return fail("no_staff");

  // OPEN day-bucket stamps stay in patientSlots for same-day / package caps, but
  // must not enter wall-clock overlap, sequence gap, or compatibility (ADR CLI-62).
  const wallClockSlots = input.patientSlots.filter((slot) => slot.countsForRest);
  const ruleOk = input.rules.every((rule) => {
    if (rule.kind === "MUTUAL_EXCLUSION") {
      const hasBefore = wallClockSlots.some(
        (slot) => slot.code === rule.beforeCode && overlaps(slot.start, slot.end, slotStart, slotEnd),
      );
      const hasAfter = wallClockSlots.some(
        (slot) => slot.code === rule.afterCode && overlaps(slot.start, slot.end, slotStart, slotEnd),
      );
      if (hasBefore && hasAfter) return false;
    }
    if (rule.kind === "SEQUENCE_GAP" && rule.afterCode === order.procedureCode) {
      const prev = wallClockSlots.find((slot) => slot.code === rule.beforeCode);
      if (prev) {
        const gapMs = slotStart.getTime() - prev.end.getTime();
        if (gapMs < (rule.minGapMinutes ?? 0) * 60_000) return false;
      }
    }
    return true;
  });
  const compat = validateProcedureCompatibilityRules({
    candidateCode: order.procedureCode,
    startAt: slotStart,
    endAt: slotEnd,
    existing: wallClockSlots.map((slot) => ({
      procedureCode: slot.code,
      startAt: slot.start,
      endAt: slot.end,
    })),
    rules: input.compatibilityRules,
  });
  if (!ruleOk || compat.length > 0) {
    return fail("rule", true);
  }
  if (restGap(input.patientSlots, slotStart, slotEnd, order.patientRestMinutes)) {
    if (guestRestExtendsPastDayClose(input.patientSlots, slotStart, order.durationMin, endLimit)) {
      return fail("rest_before_close", true);
    }
    return fail("patient_rest", true);
  }

  const candidates = input.requiredResourceId
    ? order.resources.filter((row) => row.id === input.requiredResourceId)
    : order.resources;
  if (order.resources.length === 0) return fail("no_cabin", true);
  if (input.requiredResourceId && candidates.length === 0) return fail("no_cabin", true);

  const holds = input.groupHolds ?? [];
  const now = input.now ?? slotStart;
  let cabinPool = candidates;
  if (holds.length > 0) {
    cabinPool = candidates.flatMap((resource) => {
      const bookable = bookableCapacity({
        holds,
        slotStart,
        slotEnd,
        procedureTypeId: order.procedureTypeId,
        resourceId: resource.id,
        capacity: resource.capacity,
        bookerGroupCode: order.groupCode ?? null,
        now,
      });
      if (bookable <= 0) return [];
      if (bookable >= resource.capacity) return [resource];
      return [{ ...resource, capacity: bookable }];
    });
    if (candidates.length > 0 && cabinPool.length === 0) return fail("group_hold", true);
  }

  const paired = pickStaffAndResource(
    pool,
    cabinPool,
    input.allocations,
    slotStart,
    slotEnd,
    order.id,
    order.staffMode,
    input.allocationsByStaff,
    input.allocationsByResource,
    homeOwnerByCabin,
    order.procedureTypeId,
  );
  if (!paired) {
    const anyStaffFree = pool.some((person) => {
      if (order.staffMode === "SOFT") return true;
      return (
        staffBusy(
          input.allocationsByStaff?.get(person.id) ?? input.allocations,
          person.id,
          slotStart,
          slotEnd,
          order.id,
        ) === 0
      );
    });
    return fail(anyStaffFree ? "cabin_busy" : "staff_busy", true);
  }

  return { ok: true, resource: paired.resource, staff: paired.staff };
}

/** Day-full is decided before the staff pool is read — do not report that as no_staff. */
export function placementBlockReason(
  opened: boolean,
  sawStaffPool: boolean,
  blocks: PlacementBlockCounts,
): PlacementFailureReason {
  if (!opened) return "no_slot";
  if (blocks.day_full > 0) return "day_full";
  if (blocks.same_day > 0) return "same_day";
  if (blocks.closed > 0) return "closed";
  if (!sawStaffPool) return "no_staff";
  if (blocks.rest_before_close > 0) return "rest_before_close";
  if (blocks.patient_rest > 0) return "patient_rest";
  if (blocks.lunch > 0) return "lunch";
  const ranked = (Object.entries(blocks) as Array<[PlacementFailureReason, number]>)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);
  return ranked[0]?.[0] ?? "no_slot";
}

/**
 * On a pinned civil day these reasons do not change with the 5-minute grid —
 * walking the day wastes attempts. Unpinned hunt still jumps to next morning.
 */
export function isDayInvariantPinMiss(reason: PlacementFailureReason): boolean {
  return reason === "same_day" || reason === "day_full" || reason === "closed";
}

function bumpBlockCount(blocks: PlacementBlockCounts, reason: PlacementFailureReason): void {
  if (reason === "day_full") blocks.day_full += 1;
  else if (reason === "same_day") blocks.same_day += 1;
  else if (reason === "no_staff") blocks.no_staff += 1;
  else if (reason === "closed") blocks.closed += 1;
  else if (reason === "staff_busy") blocks.staff_busy += 1;
  else if (reason === "cabin_busy" || reason === "group_hold") blocks.cabin_busy += 1;
  else if (reason === "rule") blocks.rule += 1;
  else if (reason === "patient_rest") blocks.patient_rest += 1;
  else if (reason === "lunch") blocks.lunch += 1;
  else if (reason === "rest_before_close") blocks.rest_before_close += 1;
}

function emptyBlockCounts(): PlacementBlockCounts {
  return {
    day_full: 0,
    same_day: 0,
    no_staff: 0,
    closed: 0,
    cabin_busy: 0,
    staff_busy: 0,
    rule: 0,
    patient_rest: 0,
    lunch: 0,
    rest_before_close: 0,
    outside_hours: 0,
  };
}

type DayScanAcc = {
  blocks: PlacementBlockCounts;
  sawStaff: boolean;
  opened: boolean;
  /** Saxla remembered clock was at/after civil close on this day (warning annotation only). */
  afterHoursStart?: boolean;
  dayFull?: Pick<PlacementDayVerdict, "block" | "limit" | "used" | "codes">;
};

function staffPostedOnDay(
  order: ScanOrder,
  ymd: string,
  staffByTypeAndYmd: Map<string, { id: string; fullName: string; code: string }[]>,
): boolean {
  const roster = staffByTypeAndYmd.get(`${order.procedureTypeId}|${ymd}`);
  return (roster?.length ?? 0) > 0;
}

/** Display-only reason for `placedLaterWarnings`; scan placement stays on master rollup codes. */
export function annotatePlacedLaterSkippedDay(
  verdict: PlacementDayVerdict,
  acc: DayScanAcc | undefined,
  staffPosted: boolean,
): PlacementDayVerdict {
  if (acc?.afterHoursStart) {
    return { ...verdict, reason: "outside_hours" };
  }
  if (verdict.reason === "no_staff" && staffPosted && !acc?.sawStaff) {
    return { ...verdict, reason: "outside_hours" };
  }
  return verdict;
}

export function annotatePlacedLaterSkippedDays(
  days: PlacementDayVerdict[],
  dayAcc: Map<string, DayScanAcc>,
  order: ScanOrder,
  staffByTypeAndYmd: Map<string, { id: string; fullName: string; code: string }[]>,
): PlacementDayVerdict[] {
  return days.map((day) =>
    annotatePlacedLaterSkippedDay(day, dayAcc.get(day.ymd), staffPostedOnDay(order, day.ymd, staffByTypeAndYmd)),
  );
}

function snapshotDayFull(
  order: ScanOrder,
  slots: ScanPatientSlot[],
  day: Date,
  packageCap: number,
): DayScanAcc["dayFull"] {
  const key = bakuDateKey(day);
  const block = order.quotaKey || order.procedureCode;
  const inBlock = slots.filter((slot) => {
    if (bakuDateKey(slot.start) !== key) return false;
    if (!(slot.inPackage || slot.holdsGuestDay === true)) return false;
    return (slot.quotaKey || slot.code) === block;
  });
  const codes = [...new Set(inBlock.map((slot) => slot.code))].sort();
  const useFull = order.dailyUseCap != null && inBlock.length >= order.dailyUseCap;
  if (useFull) {
    return { block, limit: order.dailyUseCap!, used: inBlock.length, codes };
  }
  const limit = order.dailyCap === undefined ? packageCap : order.dailyCap ?? undefined;
  return {
    block,
    ...(limit != null ? { limit } : {}),
    used: codes.length,
    codes,
  };
}

function noteScanDay(
  acc: Map<string, DayScanAcc>,
  ymd: string,
  reason: PlacementFailureReason,
  sawStaff: boolean,
  dayFull?: DayScanAcc["dayFull"],
): void {
  if (!ymd) return;
  let row = acc.get(ymd);
  if (!row) {
    row = { blocks: emptyBlockCounts(), sawStaff: false, opened: true };
    acc.set(ymd, row);
  }
  if (sawStaff) row.sawStaff = true;
  bumpBlockCount(row.blocks, reason);
  if (reason === "day_full" && dayFull && !row.dayFull) row.dayFull = dayFull;
}

function fillClosedScanDays(
  acc: Map<string, DayScanAcc>,
  fromYmd: string,
  toYmd: string,
  closed: Set<string>,
): void {
  if (!fromYmd || !toYmd) return;
  let cursor = fromYmd <= toYmd ? fromYmd : toYmd;
  const end = fromYmd <= toYmd ? toYmd : fromYmd;
  while (cursor <= end) {
    if (closed.has(cursor)) {
      noteScanDay(acc, cursor, "closed", false);
    }
    if (cursor === end) break;
    const next = addBakuDays(cursor, 1);
    if (next === cursor) break;
    cursor = next;
  }
}

function verdictsFromScanDays(acc: Map<string, DayScanAcc>): PlacementDayVerdict[] {
  return [...acc.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([ymd, row]) => {
      const reason = placementBlockReason(row.opened, row.sawStaff, row.blocks);
      const verdict: PlacementDayVerdict = { ymd, reason };
      if (reason === "day_full" && row.dayFull) {
        if (row.dayFull.block) verdict.block = row.dayFull.block;
        if (row.dayFull.limit != null) verdict.limit = row.dayFull.limit;
        if (row.dayFull.used != null) verdict.used = row.dayFull.used;
        if (row.dayFull.codes && row.dayFull.codes.length > 0) verdict.codes = row.dayFull.codes;
      }
      return verdict;
    });
}

const MAX_FREE_WINDOWS = 12;

function formatBakuHm(d: Date): string {
  const { hour, minute } = bakuHourMinute(d);
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function mergeHmRanges(ranges: Array<{ start: Date; end: Date }>): string[] {
  if (ranges.length === 0) return [];
  ranges.sort((a, b) => a.start.getTime() - b.start.getTime());
  const merged: Array<{ start: Date; end: Date }> = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r.start.getTime() <= last.end.getTime()) {
      if (r.end.getTime() > last.end.getTime()) last.end = r.end;
    } else {
      merged.push({ start: r.start, end: r.end });
    }
  }
  return merged
    .slice(0, MAX_FREE_WINDOWS)
    .map((r) => `${formatBakuHm(r.start)}–${formatBakuHm(r.end)}`);
}

export type DayFreeWindowsInput = {
  slotMinutes: number;
  allocations: ScanAllocation[];
  allocationsByResource: Map<string, ScanAllocation[]>;
  allocationsByStaff: Map<string, ScanAllocation[]>;
  staffByTypeAndYmd: Map<string, ScanStaff[]>;
  noonCheckoutYmd?: string;
  now?: Date;
};

/** Walk the civil day's grid; report contiguous cabin-capacity and staff-calendar gaps. */
export function dayFreeResourceWindows(
  order: ScanOrder,
  ymd: string,
  input: DayFreeWindowsInput,
): { cabinFree?: string[]; staffFree?: string[] } {
  if (order.resources.length === 0) return {};
  const win = windowForDay(order, ymd);
  const endHour =
    input.noonCheckoutYmd && ymd === input.noonCheckoutYmd
      ? Math.min(win.endHour, 12)
      : win.endHour;
  if (endHour <= win.startHour) return {};
  const step = Math.max(1, input.slotMinutes);
  const now = input.now ?? new Date();
  const todayYmd = bakuDateKey(now);
  let slot = bakuWallTime(bakuDayBounds(ymd).start, win.startHour);
  if (ymd === todayYmd && now.getTime() > slot.getTime()) {
    slot = snapUpToSlot(now, step);
  }

  let pool = input.staffByTypeAndYmd.get(`${order.procedureTypeId}|${ymd}`) ?? [];
  if (order.preferredStaffId) {
    pool = pool.filter((person) => person.id === order.preferredStaffId);
  }

  const cabinRanges: Array<{ start: Date; end: Date }> = [];
  const staffRanges: Array<{ start: Date; end: Date }> = [];
  let cabinRun: { start: Date; end: Date } | null = null;
  let staffRun: { start: Date; end: Date } | null = null;
  const endCabin = () => {
    if (cabinRun) {
      cabinRanges.push(cabinRun);
      cabinRun = null;
    }
  };
  const endStaff = () => {
    if (staffRun) {
      staffRanges.push(staffRun);
      staffRun = null;
    }
  };

  for (let guard = 0; guard < 400; guard++) {
    if (bakuDateKey(slot) !== ymd) break;
    if (bakuHourMinute(slot).hour >= endHour) break;
    const hour = bakuHourMinute(slot).hour;
    const { lunchStartHour, lunchEndHour } = order.typeHours;
    if (hour >= lunchStartHour && hour < lunchEndHour) {
      endCabin();
      endStaff();
      slot = bakuWallTime(slot, lunchEndHour);
      continue;
    }
    if (!order.afterLunchAllowed && hour >= lunchEndHour) break;
    if (!order.beforeLunchAllowed && hour < lunchEndHour) {
      endCabin();
      endStaff();
      slot = bakuWallTime(slot, lunchEndHour);
      continue;
    }
    const slotEnd = addMinutes(slot, order.durationMin);
    if (bakuDateKey(slotEnd) !== ymd || bakuHourMinute(slotEnd).hour > endHour) break;
    const lunchStart = bakuWallTime(slot, lunchStartHour);
    const lunchEnd = bakuWallTime(slot, lunchEndHour);
    if (slot.getTime() < lunchEnd.getTime() && slotEnd.getTime() > lunchStart.getTime()) {
      endCabin();
      endStaff();
      slot = lunchEnd;
      continue;
    }

    const cabinOpen = order.resources.some(
      (resource) =>
        resourceUsed(
          input.allocationsByResource.get(resource.id) ?? input.allocations,
          resource.id,
          slot,
          slotEnd,
          order.id,
        ) < resource.capacity,
    );
    const staffOpen =
      pool.length > 0 &&
      pool.some(
        (person) =>
          staffBusy(
            input.allocationsByStaff.get(person.id) ?? input.allocations,
            person.id,
            slot,
            slotEnd,
            order.id,
          ) === 0,
      );

    if (cabinOpen) {
      if (!cabinRun) cabinRun = { start: slot, end: slotEnd };
      else cabinRun.end = slotEnd;
    } else endCabin();

    if (staffOpen) {
      if (!staffRun) staffRun = { start: slot, end: slotEnd };
      else staffRun.end = slotEnd;
    } else endStaff();

    slot = addMinutes(slot, step);
  }
  endCabin();
  endStaff();

  const cabinFree = mergeHmRanges(cabinRanges);
  const staffFree = mergeHmRanges(staffRanges);
  return {
    ...(cabinFree.length > 0 ? { cabinFree } : {}),
    ...(staffFree.length > 0 ? { staffFree } : {}),
  };
}

export function attachFreeWindows(
  days: PlacementDayVerdict[],
  order: ScanOrder,
  ctx: DayFreeWindowsInput,
): PlacementDayVerdict[] {
  return days.map((day) => {
    const showWindows =
      day.reason === "cabin_busy" ||
      day.reason === "staff_busy" ||
      day.reason === "no_cabin" ||
      day.reason === "no_staff" ||
      day.reason === "no_slot" ||
      day.reason === "outside_hours" ||
      day.reason === "group_hold";
    if (!showWindows) return day;
    const needCabin = showWindows;
    const needStaff = showWindows;
    const win = dayFreeResourceWindows(order, day.ymd, ctx);
    return {
      ...day,
      ...(needCabin && win.cabinFree ? { cabinFree: win.cabinFree } : {}),
      ...(needStaff && win.staffFree ? { staffFree: win.staffFree } : {}),
    };
  });
}

/** Inclusive civil-day span between two YYYY-MM-DD keys (0 when equal). */
export function bakuYmdSpanDays(fromYmd: string, toYmd: string): number {
  const a = Date.UTC(
    Number(fromYmd.slice(0, 4)),
    Number(fromYmd.slice(5, 7)) - 1,
    Number(fromYmd.slice(8, 10)),
  );
  const b = Date.UTC(
    Number(toYmd.slice(0, 4)),
    Number(toYmd.slice(5, 7)) - 1,
    Number(toYmd.slice(8, 10)),
  );
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

/** Unpinned hunt attempt ceiling — horizon-aware, never above 4000. */
export function unpinnedAttemptCap(
  daySpanHours: number,
  slotMinutes: number,
  nowYmd: string,
  horizonEndYmd: string,
): number {
  const slotsPerDay = Math.ceil((Math.max(1, daySpanHours) * 60) / Math.max(1, slotMinutes));
  const daySpan = Math.max(1, bakuYmdSpanDays(nowYmd, horizonEndYmd) + 1);
  return Math.min(4000, Math.max(64, daySpan * slotsPerDay * 2));
}

export type DayCapSlotView = {
  code: string;
  start: Date;
  inPackage: boolean;
  quotaKey: string;
};

export type InPackageSlotView = {
  code: string;
  start: Date;
  inPackage: boolean;
};

export function buildDayCapSlotViews(patientSlots: ScanPatientSlot[]): DayCapSlotView[] {
  return patientSlots.map((slot) => ({
    code: slot.code,
    start: slot.start,
    inPackage: slot.inPackage || slot.holdsGuestDay === true,
    quotaKey: slot.quotaKey || slot.code,
  }));
}

export function buildInPackageSlotViews(patientSlots: ScanPatientSlot[]): InPackageSlotView[] {
  return patientSlots.map((slot) => ({
    code: slot.code,
    start: slot.start,
    inPackage: slot.inPackage,
  }));
}

/**
 * Sanatorium seating: a procedure with fewer free cabin windows on the horizon
 * is seated as a whole series before a looser one. Sessions of one code keep
 * their order. A pinned day stays in its place. Cabin occupancy already loaded
 * for the scan is the only input — this does not walk staff or the patient.
 */
export function orderScarceSeriesFirst(
  orders: ScanOrder[],
  input: {
    now: Date;
    slotMinutes: number;
    horizonEndYmd: string;
    closedYmds: Set<string>;
    noonCheckoutYmd?: string;
    allocations: ScanAllocation[];
  },
): ScanOrder[] {
  if (orders.length < 2) return orders;
  const loose = orders.filter((order) => !order.pinYmd);
  if (loose.length < 2) return orders;

  const byResource = new Map<string, ScanAllocation[]>();
  for (const row of input.allocations) {
    if ((row.role !== "LOCATION" && row.role !== "EQUIPMENT") || !row.resourceId) continue;
    const list = byResource.get(row.resourceId) ?? [];
    list.push(row);
    byResource.set(row.resourceId, list);
  }

  const windowsByCode = new Map<string, { windows: number; first: number }>();
  loose.forEach((order, index) => {
    if (windowsByCode.has(order.procedureCode)) return;
    windowsByCode.set(order.procedureCode, {
      windows: countFreeCabinWindows(order, input, byResource),
      first: index,
    });
  });

  const sorted = [...loose].sort((a, b) => {
    const left = windowsByCode.get(a.procedureCode)!;
    const right = windowsByCode.get(b.procedureCode)!;
    if (left.windows !== right.windows) return left.windows - right.windows;
    return left.first - right.first;
  });

  const result = orders.slice();
  let next = 0;
  for (let i = 0; i < result.length; i++) {
    if (result[i]!.pinYmd) continue;
    result[i] = sorted[next++]!;
  }
  return result;
}

function countFreeCabinWindows(
  order: ScanOrder,
  input: {
    now: Date;
    slotMinutes: number;
    horizonEndYmd: string;
    closedYmds: Set<string>;
    noonCheckoutYmd?: string;
  },
  byResource: Map<string, ScanAllocation[]>,
): number {
  if (order.resources.length === 0) return Number.MAX_SAFE_INTEGER;
  const step = Math.max(1, input.slotMinutes);
  let windows = 0;
  let ymd = bakuDateKey(input.now);
  for (let day = 0; day < 40 && ymd < input.horizonEndYmd; day++) {
    const cursorDay = ymd;
    ymd = addBakuDays(ymd, 1);
    if (input.closedYmds.has(cursorDay)) continue;
    const win = windowForDay(order, cursorDay);
    const endHour =
      input.noonCheckoutYmd && cursorDay === input.noonCheckoutYmd
        ? Math.min(win.endHour, 12)
        : win.endHour;
    if (endHour <= win.startHour) continue;
    let slot = bakuWallTime(bakuDayBounds(cursorDay).start, win.startHour);
    if (cursorDay === bakuDateKey(input.now) && input.now.getTime() > slot.getTime()) {
      slot = snapUpToSlot(input.now, step);
    }
    for (let guard = 0; guard < 300; guard++) {
      if (bakuDateKey(slot) !== cursorDay) break;
      if (bakuHourMinute(slot).hour >= endHour) break;
      const hour = bakuHourMinute(slot).hour;
      const lunchStart = order.typeHours.lunchStartHour;
      const lunchEnd = order.typeHours.lunchEndHour;
      if (hour >= lunchStart && hour < lunchEnd) {
        slot = bakuWallTime(slot, lunchEnd);
        continue;
      }
      if (!order.afterLunchAllowed && hour >= lunchEnd) break;
      if (!order.beforeLunchAllowed && hour < lunchEnd) {
        slot = bakuWallTime(slot, lunchEnd);
        continue;
      }
      const slotEnd = addMinutes(slot, order.durationMin);
      if (bakuDateKey(slotEnd) !== cursorDay || bakuHourMinute(slotEnd).hour > endHour) break;
      const overlapsLunch =
        slot.getTime() < bakuWallTime(slot, lunchEnd).getTime() &&
        slotEnd.getTime() > bakuWallTime(slot, lunchStart).getTime();
      if (overlapsLunch) {
        slot = bakuWallTime(slot, lunchEnd);
        continue;
      }
      const open = order.resources.some(
        (resource) =>
          resourceUsed(byResource.get(resource.id) ?? [], resource.id, slot, slotEnd, order.id) <
          resource.capacity,
      );
      if (open) windows += 1;
      slot = addMinutes(slot, step);
    }
  }
  return windows;
}

/**
 * Place each order on the first legal slot inside the stay.
 * Occupancy, staff and rules are the arrays passed in — this function does not touch the database.
 * Later orders in the same batch see earlier placements.
 */
export function scanProcedureSlots(input: {
  orders: ScanOrder[];
  now: Date;
  slotMinutes: number;
  packageCap: number;
  horizonEndYmd: string;
  closedYmds: Set<string>;
  noonCheckoutYmd?: string;
  staffByTypeAndYmd: Map<string, ScanStaff[]>;
  rules: ScanRule[];
  rotationRules: ScanRotationRule[];
  compatibilityRules: ScanCompatRule[];
  patientSlots: ScanPatientSlot[];
  rotationContext: RotationContextSlot[];
  allocations: ScanAllocation[];
  /** Wall-clock stop (Date.now()). Remaining orders miss with hitAttemptCap. */
  deadlineMs?: number;
  groupHolds?: import("@/domain/planning/group-hold").GroupHoldView[];
  /** Remembered Saxla clock; applies only on `courseStartYmd`. */
  courseHm?: CourseSearchHm;
  /** First placement day (`startOn` or today). */
  courseStartYmd?: string;
}): { planned: PlannedPlacement[]; failures: PlacementFailure[]; budgetHit?: boolean } {
  const planned: PlannedPlacement[] = [];
  const failures: PlacementFailure[] = [];
  const occupancy = indexScanAllocations(input.allocations);
  const nowYmd = bakuDateKey(input.now);
  const courseHm: CourseSearchHm = input.courseHm ?? (bakuHourMinute(input.now) as CourseSearchHm);
  const startYmd = input.courseStartYmd ?? nowYmd;
  let budgetHit = false;
  let dayViewCache: {
    slotsLen: number;
    dayCapSlots: DayCapSlotView[];
    inPackageSlots: InPackageSlotView[];
  } | null = null;

  const dayViews = () => {
    const len = input.patientSlots.length;
    if (dayViewCache && dayViewCache.slotsLen === len) return dayViewCache;
    dayViewCache = {
      slotsLen: len,
      dayCapSlots: buildDayCapSlotViews(input.patientSlots),
      inPackageSlots: buildInPackageSlotViews(input.patientSlots),
    };
    return dayViewCache;
  };

  const pushBudgetMiss = (order: ScanOrder, searchFrom: Date) => {
    const searchHm = bakuHourMinute(searchFrom);
    failures.push({
      orderId: order.id,
      procedureCode: order.procedureCode,
      procedureName: order.procedureName,
      reason: "no_slot",
      ymd: order.pinYmd || nowYmd,
      staffName: order.preferredStaffName?.trim() || undefined,
      searchFrom: `${bakuDateKey(searchFrom)} ${String(searchHm.hour).padStart(2, "0")}:${String(searchHm.minute).padStart(2, "0")}`,
      counts: emptyBlockCounts(),
      attempts: 0,
      hitAttemptCap: true,
    });
  };

  for (const order of input.orders) {
    if (budgetHit) {
      const pinStartHour = order.pinYmd
        ? windowForDay(order, order.pinYmd).startHour
        : order.typeHours.dayStartHour;
      pushBudgetMiss(
        order,
        pinSearchFrom(
          input.now,
          order.pinYmd,
          pinStartHour,
          courseHm,
          nowYmd,
          input.slotMinutes,
          undefined,
          startYmd,
        ),
      );
      continue;
    }
    if (
      input.deadlineMs != null &&
      Number.isFinite(input.deadlineMs) &&
      Date.now() >= input.deadlineMs
    ) {
      budgetHit = true;
      const pinStartHour = order.pinYmd
        ? windowForDay(order, order.pinYmd).startHour
        : order.typeHours.dayStartHour;
      pushBudgetMiss(
        order,
        pinSearchFrom(
          input.now,
          order.pinYmd,
          pinStartHour,
          courseHm,
          nowYmd,
          input.slotMinutes,
          undefined,
          startYmd,
        ),
      );
      continue;
    }

    if (order.resources.length === 0) {
      failures.push({
        orderId: order.id,
        procedureCode: order.procedureCode,
        procedureName: order.procedureName,
        reason: "no_cabin",
      });
      continue;
    }

    const pinStartHour = order.pinYmd
      ? windowForDay(order, order.pinYmd).startHour
      : order.typeHours.dayStartHour;
    const searchFrom = pinSearchFrom(
      input.now,
      order.pinYmd,
      pinStartHour,
      courseHm,
      nowYmd,
      input.slotMinutes,
      undefined,
      startYmd,
    );
    const searchYmd = bakuDateKey(searchFrom);
    let slotStart = nextOpenSlot(
      searchFrom,
      order,
      input.closedYmds,
      input.horizonEndYmd,
      input.slotMinutes,
      input.noonCheckoutYmd,
      courseHm,
      startYmd,
      nowYmd,
      input.now,
    );
    if (slotStart && !order.afterLunchAllowed && bakuHourMinute(slotStart).hour >= order.typeHours.lunchEndHour) {
      slotStart = nextMorning(
        slotStart,
        order,
        input.closedYmds,
        input.horizonEndYmd,
        input.slotMinutes,
        input.noonCheckoutYmd,
        courseHm,
        startYmd,
        nowYmd,
        input.now,
      );
    }
    if (slotStart && !order.beforeLunchAllowed && bakuHourMinute(slotStart).hour < order.typeHours.lunchEndHour) {
      slotStart = nextOpenSlot(
        bakuWallTime(slotStart, order.typeHours.lunchEndHour),
        order,
        input.closedYmds,
        input.horizonEndYmd,
        input.slotMinutes,
        input.noonCheckoutYmd,
        courseHm,
        startYmd,
        nowYmd,
        input.now,
      );
    }

    let placed: PlannedPlacement | null = null;
    let sawStaffPool = false;
    let lastYmd = "";
    const blocks = emptyBlockCounts();
    const dayAcc = new Map<string, DayScanAcc>();
    if (
      !order.pinYmd &&
      startYmd === searchYmd &&
      slotStart &&
      bakuDateKey(slotStart) > searchYmd &&
      courseHmAtOrPastDayClose(courseHm, windowForDay(order, searchYmd))
    ) {
      let row = dayAcc.get(searchYmd);
      if (!row) {
        row = { blocks: emptyBlockCounts(), sawStaff: false, opened: true };
        dayAcc.set(searchYmd, row);
      }
      row.afterHoursStart = true;
    }
    const opened = slotStart != null;
    const daySpanHours = Math.max(
      1,
      order.typeHours.dayEndHour - order.typeHours.dayStartHour,
    );
    const attemptCap = order.pinYmd
      ? Math.max(48, Math.ceil((daySpanHours * 60) / Math.max(1, input.slotMinutes)) * 2)
      : unpinnedAttemptCap(daySpanHours, input.slotMinutes, nowYmd, input.horizonEndYmd);
    let attempt = 0;
    let hitAttemptCap = false;

    const candidateInput = (start: Date, end: Date) => {
      const views = dayViews();
      return {
        order,
        slotStart: start,
        slotEnd: end,
        packageCap: input.packageCap,
        closedYmds: input.closedYmds,
        noonCheckoutYmd: input.noonCheckoutYmd,
        staffByTypeAndYmd: input.staffByTypeAndYmd,
        rules: input.rules,
        rotationRules: input.rotationRules,
        compatibilityRules: input.compatibilityRules,
        patientSlots: input.patientSlots,
        rotationContext: input.rotationContext,
        allocations: input.allocations,
        allocationsByResource: occupancy.byResource,
        allocationsByStaff: occupancy.byStaff,
        dayCapSlots: views.dayCapSlots,
        inPackageSlots: views.inPackageSlots,
        groupHolds: input.groupHolds,
        now: input.now,
      };
    };

    // Prefail: day-invariant pin misses need one check, not a full grid walk.
    if (order.pinYmd && slotStart && bakuDateKey(slotStart) === order.pinYmd) {
      const preStart = avoidLunchOverlap(slotStart, order.durationMin, order.typeHours);
      const preEnd = addMinutes(preStart, order.durationMin);
      const pre = evaluateCandidateSlot(candidateInput(preStart, preEnd));
      if (!pre.ok && isDayInvariantPinMiss(pre.reason)) {
        if (pre.sawStaffPool) sawStaffPool = true;
        bumpBlockCount(blocks, pre.reason);
        lastYmd = order.pinYmd;
        noteScanDay(
          dayAcc,
          order.pinYmd,
          pre.reason,
          pre.sawStaffPool,
          pre.reason === "day_full"
            ? snapshotDayFull(order, input.patientSlots, preStart, input.packageCap)
            : undefined,
        );
        attempt = 1;
        slotStart = null;
      }
    }

    for (; attempt < attemptCap && slotStart && !placed; attempt++) {
      if (
        input.deadlineMs != null &&
        Number.isFinite(input.deadlineMs) &&
        Date.now() >= input.deadlineMs
      ) {
        budgetHit = true;
        hitAttemptCap = true;
        slotStart = null;
        break;
      }
      if (order.pinYmd && bakuDateKey(slotStart) !== order.pinYmd) {
        slotStart = null;
        break;
      }
      slotStart = avoidLunchOverlap(slotStart, order.durationMin, order.typeHours);
      if (!order.afterLunchAllowed && bakuHourMinute(slotStart).hour >= order.typeHours.lunchEndHour) {
        slotStart = nextMorning(
          slotStart,
          order,
          input.closedYmds,
          input.horizonEndYmd,
          input.slotMinutes,
          input.noonCheckoutYmd,
          courseHm,
          startYmd,
          nowYmd,
          input.now,
        );
        continue;
      }
      if (!order.beforeLunchAllowed && bakuHourMinute(slotStart).hour < order.typeHours.lunchEndHour) {
        slotStart = nextOpenSlot(
          bakuWallTime(slotStart, order.typeHours.lunchEndHour),
          order,
          input.closedYmds,
          input.horizonEndYmd,
          input.slotMinutes,
          input.noonCheckoutYmd,
          courseHm,
          startYmd,
          nowYmd,
          input.now,
        );
        continue;
      }

      const slotEnd = addMinutes(slotStart, order.durationMin);
      lastYmd = bakuDateKey(slotStart);
      const verdict = evaluateCandidateSlot(candidateInput(slotStart, slotEnd));
      if (!verdict.ok) {
        if (verdict.sawStaffPool) sawStaffPool = true;
        bumpBlockCount(blocks, verdict.reason);
        noteScanDay(
          dayAcc,
          lastYmd,
          verdict.reason,
          verdict.sawStaffPool,
          verdict.reason === "day_full"
            ? snapshotDayFull(order, input.patientSlots, slotStart, input.packageCap)
            : undefined,
        );
        // Day-invariant on pin: answer does not change with +5 min — miss now.
        if (order.pinYmd && isDayInvariantPinMiss(verdict.reason)) {
          slotStart = null;
          continue;
        }
        // A pinned day stays on that civil day. Jumping to the next morning
        // makes the pin check abort the afternoon after the first miss.
        const jumpMorning =
          !order.pinYmd &&
          (verdict.reason === "day_full" ||
            verdict.reason === "same_day" ||
            verdict.reason === "no_staff" ||
            verdict.reason === "closed");
        if (verdict.reason === "cabin_busy") {
          const cabinAt = nextCabinGridTime(
            order,
            slotStart,
            input.allocations,
            input.slotMinutes,
          );
          const next = cabinAt
            ? nextOpenSlot(
                cabinAt,
                order,
                input.closedYmds,
                input.horizonEndYmd,
                input.slotMinutes,
                input.noonCheckoutYmd,
                courseHm,
                startYmd,
                nowYmd,
                input.now,
              )
            : null;
          if (
            !next ||
            next.getTime() <= slotStart.getTime() ||
            (order.pinYmd && bakuDateKey(next) !== order.pinYmd)
          ) {
            slotStart = null;
          } else {
            slotStart = next;
          }
          continue;
        }
        slotStart = jumpMorning
          ? nextMorning(
              slotStart,
              order,
              input.closedYmds,
              input.horizonEndYmd,
              input.slotMinutes,
              input.noonCheckoutYmd,
              courseHm,
              startYmd,
              nowYmd,
              input.now,
            )
          : nextOpenSlot(
              addMinutes(slotStart, input.slotMinutes),
              order,
              input.closedYmds,
              input.horizonEndYmd,
              input.slotMinutes,
              input.noonCheckoutYmd,
              courseHm,
              startYmd,
              nowYmd,
              input.now,
            );
        continue;
      }
      sawStaffPool = true;

      placed = {
        orderId: order.id,
        organizationId: order.organizationId,
        procedureCode: order.procedureCode,
        procedureName: order.procedureName,
        bodyPart: order.bodyPart,
        slotStart,
        slotEnd,
        resourceId: verdict.resource.id,
        physicalRole: order.physicalRole,
        staffId: verdict.staff.id,
        patientRestMinutes: order.patientRestMinutes,
        inPackage: order.inPackage,
        resourceGapMinutes: order.resourceGapMinutes,
      };
      input.patientSlots.push({
        code: order.procedureCode,
        bodyPart: order.bodyPart,
        start: slotStart,
        end: slotEnd,
        patientRestMinutes: order.patientRestMinutes,
        inPackage: order.inPackage,
        quotaKey: order.quotaKey,
        countsForRest: true,
        holdsGuestDay: order.shareGuestDayCap === true,
      });
      input.rotationContext.push({
        procedureCode: order.procedureCode,
        bodyPart: order.bodyPart,
        startAt: slotStart,
        endAt: slotEnd,
      });
      const cabinRow: ScanAllocation = {
        role: order.physicalRole,
        resourceId: verdict.resource.id,
        practitionerId: null,
        startsAt: slotStart,
        endsAt: slotEnd,
        procedureOrderId: order.id,
        resourceGapMinutes: order.resourceGapMinutes,
        procedureTypeId: order.procedureTypeId,
      };
      const staffRow: ScanAllocation = {
        role: "STAFF",
        resourceId: null,
        practitionerId: verdict.staff.id,
        startsAt: slotStart,
        endsAt: slotEnd,
        procedureOrderId: order.id,
        resourceGapMinutes: 0,
        procedureTypeId: order.procedureTypeId,
      };
      input.allocations.push(cabinRow, staffRow);
      occupancy.add(cabinRow);
      occupancy.add(staffRow);
    }

    if (placed) {
      const placedYmd = bakuDateKey(placed.slotStart);
      if (placedYmd > searchYmd) {
        const dayBefore = addBakuDays(placedYmd, -1);
        if (searchYmd <= dayBefore) {
          fillClosedScanDays(dayAcc, searchYmd, dayBefore, input.closedYmds);
        }
        const skipped = annotatePlacedLaterSkippedDays(
          verdictsFromScanDays(dayAcc).filter((day) => day.ymd < placedYmd),
          dayAcc,
          order,
          input.staffByTypeAndYmd,
        );
        if (skipped.length > 0) {
          placed = { ...placed, skippedDays: skipped };
        }
      }
      planned.push(placed);
    }
    else {
      if (attempt >= attemptCap && !placed) hitAttemptCap = true;
      const searchHm = bakuHourMinute(searchFrom);
      fillClosedScanDays(dayAcc, searchYmd, lastYmd || order.pinYmd || searchYmd, input.closedYmds);
      const days = attachFreeWindows(verdictsFromScanDays(dayAcc), order, {
        slotMinutes: input.slotMinutes,
        allocations: input.allocations,
        allocationsByResource: occupancy.byResource,
        allocationsByStaff: occupancy.byStaff,
        staffByTypeAndYmd: input.staffByTypeAndYmd,
        noonCheckoutYmd: input.noonCheckoutYmd,
        now: input.now,
      });
      failures.push({
        orderId: order.id,
        procedureCode: order.procedureCode,
        procedureName: order.procedureName,
        reason:
          hitAttemptCap &&
          blocks.day_full +
            blocks.same_day +
            blocks.cabin_busy +
            blocks.rule +
            blocks.patient_rest +
            blocks.rest_before_close +
            blocks.lunch +
            blocks.staff_busy +
            blocks.no_staff +
            blocks.closed ===
            0
          ? "no_slot"
          : placementBlockReason(opened, sawStaffPool, blocks),
        ymd: lastYmd || order.pinYmd || undefined,
        ...(days.length > 0 ? { days } : {}),
        staffName: order.preferredStaffName?.trim() || undefined,
        searchFrom: `${bakuDateKey(searchFrom)} ${String(searchHm.hour).padStart(2, "0")}:${String(searchHm.minute).padStart(2, "0")}`,
        counts: { ...blocks },
        attempts: attempt,
        hitAttemptCap,
      });
    }
  }

  return { planned, failures, ...(budgetHit ? { budgetHit: true } : {}) };
}
