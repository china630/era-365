import { bakuDateKey, parseBakuDateTime } from "@/lib/baku-day";
import {
  clampSaxlaStartNotInPast,
  formatSaxlaHm,
  parseSaxlaHm,
  saxlaRememberAndSearchClock,
} from "@/domain/planning/saxla-start-hm";

/**
 * Pure preview for the super-admin procedure window (spec v3 / v7).
 * Does not touch the database. Rhythm is counted across every bath in one
 * series, not per SKU. Seated sessions move only when the request says so.
 */

export type PaidPlacementMode = "AUTO" | "DAY_MANUAL" | "DAY_TIME_MANUAL";

export type V3Day = { ymd: string; closed?: boolean; checkout?: boolean };

export type V3Seat = {
  orderId: string;
  procedureCode: string;
  procedureName: string;
  ymd: string;
  time: string;
  cabin: string;
  staff: string;
  inPackage: boolean;
  /** Reception already took payment. The stepper must not remove it. */
  paid: boolean;
  started: boolean;
  blockCode: string;
  seriesId: string | null;
  bodyPart: string | null;
  /** Explicit cabin the doctor already chose. The planner does not assign one. */
  cabinId?: string;
  /** Explicit staff the doctor already chose. */
  staffId?: string;
  siteIds?: string[];
  note?: string | null;
};

export type V3CatalogRow = {
  code: string;
  name: string;
  blockCode: string;
  blockName: string;
  blockOrder: number;
  /** Procedure is a member of the patient's package. */
  inPackageMenu: boolean;
  allowPaidSameDayRepeat: boolean;
  /** Daily cap of package sessions in this block. Paid sessions ignore it. */
  dayCap: number;
  seriesId: string | null;
  /** Baths then rest days. Null = not a series. */
  rhythm: { baths: number; rest: number } | null;
  /** Body parts this code must not use. Checked on the code itself, not a predecessor. */
  blockedBodyParts: string[];
  price: number | null;
};

export type V3PlanInput = {
  todayYmd: string;
  version: string;
  days: V3Day[];
  seats: V3Seat[];
  catalog: V3CatalogRow[];
  paidPlacementMode: PaidPlacementMode;
  /** Windows the clinic can offer. First free one is the automatic time. */
  windows: string[];
  /** Today's search floor (may be bumped when remembered time already passed). */
  searchStartHm?: string;
  /** Remembered course clock for future stay days (staff choice or prior audit). */
  rememberedStartHm?: string;
  /** Saxla first placement day; remembered hm applies only here. */
  courseStartYmd?: string;
};

export type V3Lane = {
  procedureCode: string;
  /** Package stepper: desired package seats. Paid stepper: desired paid seats. */
  autoTarget: number;
  kind: "package" | "paid";
};

export type V3Request = {
  baseVersion?: string;
  lanes?: V3Lane[];
  cellAdds?: Array<{
    procedureCode: string;
    ymd: string;
    time?: string;
    confirmedPaid?: boolean;
    cabinId?: string;
    staffId?: string | null;
  }>;
  moves?: Array<{
    orderId: string;
    toYmd: string;
    time?: string;
    cabinId?: string;
    staffId?: string | null;
  }>;
  /** Cabin or staff on an existing order. Does not move the clock. */
  seatEdits?: Array<{ orderId: string; cabinId?: string; staffId?: string | null }>;
  cancels?: Array<{ orderId: string }>;
  /** Paid sessions on miss days. Omit ymd to take every paid-only miss day. */
  unplacedPaidAdds?: Array<{ procedureCode: string; ymd?: string; confirmed?: boolean }>;
  /** Package seats after the last miss day. Disabled when no such day exists. */
  unplacedPackageContinue?: Array<{ procedureCode: string }>;
  answers?: {
    checkoutMorning?: "place" | "skip";
    addAsPaid?: "paid" | "skip";
    holes?: "continue" | "fresh";
  };
  bathLayout?: "continue" | "fresh";
  startOn?: string;
  startHm?: string;
  /** Retry seating on existing PROPOSED rows (Досадить). */
  seatOrderIds?: string[];
};

export type MissReason =
  | "closed"
  | "same_day"
  | "day_full"
  | "bath_rest"
  | "series_rhythm"
  | "checkout_closed"
  | "contraindicated"
  | "paid_locked"
  | "no_slot"
  | "time_not_offered";

export type V3Ask = {
  kind: "checkoutMorning" | "addAsPaid" | "holes";
  procedureCode: string;
  ymd?: string;
  qty: number;
};

export type V3Placed = {
  orderId: string;
  procedureCode: string;
  ymd: string;
  time: string;
  cabin: string;
  staff: string;
  inPackage: boolean;
  source: "auto" | "manual" | "move";
  actionSource: "stepper" | "autoplan" | "click" | "reschedule";
};

export type V3Plan = {
  version: string;
  stale: boolean;
  asks: V3Ask[];
  placed: V3Placed[];
  cancelled: string[];
  moved: V3Placed[];
  misses: Array<{
    procedureCode: string;
    procedureName: string;
    inPackage: boolean;
    paidOnly: boolean;
    packageContinueAvailable: boolean;
    days: Array<{ ymd: string; reason: MissReason; block?: string; used?: number; cap?: number }>;
  }>;
  keptOld: Array<{ orderId: string; ymd: string; reason: MissReason }>;
  seats: V3Seat[];
};

function dayNumber(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

function catalogOf(input: V3PlanInput, code: string): V3CatalogRow | undefined {
  return input.catalog.find((row) => row.code === code);
}

function layout(request: V3Request): "continue" | "fresh" {
  return request.answers?.holes ?? request.bathLayout ?? "continue";
}

/** Streak of baths immediately before ymd. A gap of at least `rest` days resets it. */
export function streakBefore(
  ymd: string,
  seriesId: string,
  rest: number,
  seats: readonly V3Seat[],
): number {
  const prev = seats
    .filter((seat) => seat.seriesId === seriesId && seat.ymd < ymd)
    .map((seat) => seat.ymd)
    .filter((value, index, all) => all.indexOf(value) === index)
    .sort();
  if (prev.length === 0) return 0;
  const last = prev[prev.length - 1]!;
  if (dayNumber(ymd) - dayNumber(last) - 1 >= rest) return 0;
  let streak = 1;
  for (let i = prev.length - 1; i > 0; i -= 1) {
    const gap = dayNumber(prev[i]!) - dayNumber(prev[i - 1]!) - 1;
    if (gap >= rest) break;
    streak += 1;
  }
  return streak;
}

export function rhythmBlockReason(
  ymd: string,
  row: V3CatalogRow,
  seats: readonly V3Seat[],
): "bath_rest" | "series_rhythm" | null {
  if (!row.seriesId || !row.rhythm) return null;
  const { baths, rest } = row.rhythm;
  if (streakBefore(ymd, row.seriesId, rest, seats) >= baths) return "bath_rest";
  const probe: V3Seat = {
    orderId: "probe",
    procedureCode: row.code,
    procedureName: row.name,
    ymd,
    time: "09:00",
    cabin: "",
    staff: "",
    inPackage: true,
    paid: false,
    started: false,
    blockCode: row.blockCode,
    seriesId: row.seriesId,
    bodyPart: null,
  };
  const withProbe = [...seats, probe];
  const later = withProbe.filter((seat) => seat.seriesId === row.seriesId && seat.ymd > ymd);
  for (const seat of later) {
    if (streakBefore(seat.ymd, row.seriesId, rest, withProbe) >= baths) return "series_rhythm";
  }
  return null;
}

function packageCount(seats: readonly V3Seat[], blockCode: string, ymd: string): number {
  return seats.filter((seat) => seat.inPackage && seat.blockCode === blockCode && seat.ymd === ymd).length;
}

function sameCodeSeated(seats: readonly V3Seat[], code: string, ymd: string, onlyPackage: boolean): boolean {
  return seats.some(
    (seat) => seat.procedureCode === code && seat.ymd === ymd && (!onlyPackage || seat.inPackage),
  );
}

function dayVerdict(input: {
  ymd: string;
  day: V3Day | undefined;
  row: V3CatalogRow;
  seats: readonly V3Seat[];
  asPackage: boolean;
  checkoutAllowed: boolean;
}): MissReason | null {
  if (!input.day) return "no_slot";
  if (input.day.closed) return "closed";
  if (input.day.checkout && !input.checkoutAllowed) return "checkout_closed";
  if (input.asPackage && sameCodeSeated(input.seats, input.row.code, input.ymd, true)) return "same_day";
  if (
    !input.asPackage &&
    !input.row.allowPaidSameDayRepeat &&
    sameCodeSeated(input.seats, input.row.code, input.ymd, false)
  ) {
    return "same_day";
  }
  if (input.asPackage && packageCount(input.seats, input.row.blockCode, input.ymd) >= input.row.dayCap) {
    return "day_full";
  }
  return rhythmBlockReason(input.ymd, input.row, input.seats);
}

function contraindicated(row: V3CatalogRow, bodyPart: string | null): boolean {
  if (!bodyPart) return false;
  return row.blockedBodyParts.map((value) => value.toUpperCase()).includes(bodyPart.toUpperCase());
}

function earliestPlanYmd(input: V3PlanInput, request: V3Request): string {
  if (request.startOn && request.startOn >= input.todayYmd) return request.startOn;
  return input.todayYmd;
}

function searchDays(input: V3PlanInput, request: V3Request, row: V3CatalogRow, seats: readonly V3Seat[]): V3Day[] {
  const floorYmd = earliestPlanYmd(input, request);
  const course = input.days.filter((day) => !day.checkout && day.ymd >= floorYmd);
  if (!row.seriesId) return course;
  if (layout(request) === "fresh") {
    return course.filter((day) => day.ymd >= floorYmd);
  }
  const last = seats
    .filter((seat) => seat.seriesId === row.seriesId)
    .map((seat) => seat.ymd)
    .sort()
    .pop();
  if (!last) return course.filter((day) => day.ymd >= floorYmd);
  return course.filter((day) => day.ymd > last);
}

export function v3SearchFloorHm(input: V3PlanInput, ymd: string): string | undefined {
  if (ymd < input.todayYmd) return undefined;
  const open = input.windows[0];
  const close = input.windows[input.windows.length - 1];
  const startYmd = input.courseStartYmd ?? input.todayYmd;
  if (ymd > startYmd) {
    return open;
  }
  const remembered = input.rememberedStartHm ?? input.searchStartHm;
  if (!remembered && !input.searchStartHm) return open;
  if (ymd === input.todayYmd) {
    const floor = input.searchStartHm ?? remembered;
    if (close && floor && floor >= close) return undefined;
    return floor;
  }
  const floor = remembered ?? input.searchStartHm;
  if (!floor) return open;
  if (close && floor >= close) return undefined;
  return floor > (open ?? "00:00") ? floor : open;
}

function timeAllowed(input: V3PlanInput, ymd: string, time: string): boolean {
  if (!input.windows.includes(time)) return false;
  const floor = v3SearchFloorHm(input, ymd);
  if (floor && time < floor) return false;
  return true;
}

function offeredWindows(input: V3PlanInput, ymd: string): string[] {
  const floor = v3SearchFloorHm(input, ymd);
  if (floor) return input.windows.filter((time) => time >= floor);
  return input.windows;
}

function nextTime(input: V3PlanInput, seats: readonly V3Seat[], ymd: string): string | null {
  const taken = new Set(seats.filter((seat) => seat.ymd === ymd).map((seat) => seat.time));
  return offeredWindows(input, ymd).find((time) => !taken.has(time)) ?? null;
}

function pushSeat(
  seats: V3Seat[],
  row: V3CatalogRow,
  ymd: string,
  time: string,
  asPackage: boolean,
  id: string,
  template?: V3Seat | null,
): V3Seat {
  const seat: V3Seat = {
    orderId: id,
    procedureCode: row.code,
    procedureName: row.name,
    ymd,
    time,
    cabin: "auto",
    staff: "auto",
    inPackage: asPackage,
    paid: false,
    started: false,
    blockCode: row.blockCode,
    seriesId: row.seriesId,
    bodyPart: template?.bodyPart ?? null,
    ...(template?.siteIds?.length ? { siteIds: [...template.siteIds] } : {}),
    ...(template?.note != null ? { note: template.note } : {}),
    ...(template?.cabinId ? { cabinId: template.cabinId } : {}),
    ...(template?.staffId ? { staffId: template.staffId } : {}),
  };
  seats.push(seat);
  return seat;
}

function missDay(
  row: V3CatalogRow,
  ymd: string,
  reason: MissReason,
  seats: readonly V3Seat[],
): { ymd: string; reason: MissReason; block?: string; used?: number; cap?: number } {
  if (reason !== "day_full") return { ymd, reason };
  return {
    ymd,
    reason,
    block: row.blockName,
    used: packageCount(seats, row.blockCode, ymd),
    cap: row.dayCap,
  };
}

function peel(seats: V3Seat[], code: string, todayYmd: string, removeCount: number, paidFirst: boolean): { cancelled: string[]; locked: number } {
  const cancelled: string[] = [];
  let locked = 0;
  for (let left = removeCount; left > 0; left -= 1) {
    const candidates = seats
      .filter((seat) => seat.procedureCode === code && !seat.started && seat.ymd >= todayYmd)
      .sort((a, b) => (a.ymd === b.ymd ? b.time.localeCompare(a.time) : b.ymd.localeCompare(a.ymd)));
    const pick = candidates.find((seat) => {
      if (seat.paid) return false;
      if (paidFirst) return !seat.inPackage;
      return true;
    }) ?? candidates.find((seat) => !seat.paid);
    if (!pick) {
      locked = candidates.filter((seat) => seat.paid).length;
      break;
    }
    cancelled.push(pick.orderId);
    const index = seats.findIndex((seat) => seat.orderId === pick.orderId);
    if (index >= 0) seats.splice(index, 1);
  }
  return { cancelled, locked };
}

/** Merge Saxla dialog clock into preview/commit planning floors. */
export function v3PlanInputWithRequestStart(
  input: V3PlanInput,
  request: V3Request,
  now: Date,
): V3PlanInput {
  if (!request.startOn || !request.startHm) return input;
  const chosenHm = parseSaxlaHm(request.startHm);
  if (!chosenHm) return input;
  const rawExplicit = parseBakuDateTime(request.startOn, formatSaxlaHm(chosenHm));
  const startAt = clampSaxlaStartNotInPast(rawExplicit, now);
  const priorHm = input.rememberedStartHm ? parseSaxlaHm(input.rememberedStartHm) : null;
  const clocks = saxlaRememberAndSearchClock({
    rawExplicit,
    chosenHm,
    priorHm,
    startAt,
  });
  const courseStartYmd =
    request.startOn && request.startOn >= input.todayYmd
      ? request.startOn
      : bakuDateKey(startAt);
  return {
    ...input,
    rememberedStartHm: clocks.rememberedStartHm,
    searchStartHm: clocks.searchStartHm,
    courseStartYmd,
  };
}

export function planAssignV3(input: V3PlanInput, request: V3Request): V3Plan {
  const stale = Boolean(request.baseVersion && request.baseVersion !== input.version);
  const seats = input.seats.map((seat) => ({ ...seat }));
  const placed: V3Placed[] = [];
  const moved: V3Placed[] = [];
  const cancelled: string[] = [];
  const asks: V3Ask[] = [];
  const misses: V3Plan["misses"] = [];
  const keptOld: V3Plan["keptOld"] = [];
  if (stale) {
    return { version: input.version, stale, asks, placed, cancelled, moved, misses, keptOld, seats };
  }

  for (const cancel of request.cancels ?? []) {
    const seat = seats.find((row) => row.orderId === cancel.orderId);
    if (!seat || seat.started || seat.paid) {
      if (seat?.paid) keptOld.push({ orderId: seat.orderId, ymd: seat.ymd, reason: "paid_locked" });
      continue;
    }
    cancelled.push(seat.orderId);
    seats.splice(seats.indexOf(seat), 1);
  }

  const checkoutAllowed = request.answers?.checkoutMorning === "place";
  for (const move of request.moves ?? []) {
    const seat = seats.find((row) => row.orderId === move.orderId);
    const row = seat ? catalogOf(input, seat.procedureCode) : undefined;
    if (!seat || !row || seat.started) continue;
    const others = seats.filter((item) => item.orderId !== seat.orderId);
    const day = input.days.find((item) => item.ymd === move.toYmd);
    const reason = dayVerdict({
      ymd: move.toYmd,
      day,
      row: { ...row, blockedBodyParts: contraindicated(row, seat.bodyPart) ? ["FULL_BODY"] : [] },
      seats: others,
      asPackage: seat.inPackage,
      checkoutAllowed,
    });
    const forced = contraindicated(row, seat.bodyPart) ? "contraindicated" : reason;
    if (forced) {
      keptOld.push({ orderId: seat.orderId, ymd: seat.ymd, reason: forced === "day_full" && !seat.inPackage ? "no_slot" : forced });
      continue;
    }
    const time = move.time ?? nextTime(input, others, move.toYmd);
    if (!time || (move.time && !input.windows.includes(move.time))) {
      keptOld.push({ orderId: seat.orderId, ymd: seat.ymd, reason: "time_not_offered" });
      continue;
    }
    seat.ymd = move.toYmd;
    seat.time = time;
    moved.push({
      orderId: seat.orderId,
      procedureCode: seat.procedureCode,
      ymd: seat.ymd,
      time: seat.time,
      cabin: seat.cabin,
      staff: seat.staff,
      inPackage: seat.inPackage,
      source: "move",
      actionSource: "reschedule",
    });
  }

  for (const lane of request.lanes ?? []) {
    const row = catalogOf(input, lane.procedureCode);
    if (!row) continue;
    const mine = () =>
      seats.filter(
        (seat) => seat.procedureCode === row.code && (lane.kind === "package" ? seat.inPackage : !seat.inPackage),
      );
    while (mine().length > lane.autoTarget) {
      const before = mine().length;
      const peeled = peel(seats, row.code, input.todayYmd, 1, true);
      cancelled.push(...peeled.cancelled);
      if (peeled.cancelled.length === 0 || mine().length >= before && peeled.cancelled.length === 0) {
        misses.push({
          procedureCode: row.code,
          procedureName: row.name,
          inPackage: lane.kind === "package",
          paidOnly: false,
          packageContinueAvailable: false,
          days: [{ ymd: input.todayYmd, reason: "paid_locked" }],
        });
        break;
      }
    }
    if (mine().length >= lane.autoTarget) continue;
    const need = lane.autoTarget - mine().length;
    const asPackage = lane.kind === "package";
    const templateSeat = mine()[0] ?? null;
    const dayNotes: V3Plan["misses"][number]["days"] = [];
    let made = 0;
    const days = searchDays(input, request, row, seats);
    for (const day of days) {
      if (made >= need) break;
      const verdict = dayVerdict({
        ymd: day.ymd,
        day,
        row,
        seats,
        asPackage,
        checkoutAllowed: false,
      });
      if (verdict) {
        dayNotes.push(missDay(row, day.ymd, verdict, seats));
        continue;
      }
      const time = nextTime(input, seats, day.ymd);
      if (!time) {
        dayNotes.push({ ymd: day.ymd, reason: "no_slot" });
        continue;
      }
      const seat = pushSeat(
        seats,
        row,
        day.ymd,
        time,
        asPackage,
        `new:${row.code}:${day.ymd}:${made}`,
        templateSeat,
      );
      placed.push({
        orderId: seat.orderId,
        procedureCode: row.code,
        ymd: day.ymd,
        time,
        cabin: seat.cabin,
        staff: seat.staff,
        inPackage: asPackage,
        source: "auto",
        actionSource: "stepper",
      });
      made += 1;
    }
    if (made < need) {
      const checkout = input.days.find((day) => day.checkout);
      const paidOnly = asPackage && dayNotes.some((note) => note.reason === "day_full");
      if (checkout && !checkout.closed && request.answers?.checkoutMorning !== "skip" && !checkoutAllowed) {
        asks.push({ kind: "checkoutMorning", procedureCode: row.code, ymd: checkout.ymd, qty: need - made });
      }
      const later = input.days.filter((day) => !day.checkout && day.ymd > (dayNotes[dayNotes.length - 1]?.ymd ?? ""));
      misses.push({
        procedureCode: row.code,
        procedureName: row.name,
        inPackage: asPackage,
        paidOnly,
        packageContinueAvailable: later.some((day) => !dayVerdict({ ymd: day.ymd, day, row, seats, asPackage: true, checkoutAllowed: false })),
        days: dayNotes,
      });
    }
  }

  const confirmedPaid = request.answers?.addAsPaid === "paid";
  for (const cell of request.cellAdds ?? []) {
    const row = catalogOf(input, cell.procedureCode);
    if (!row) continue;
    const day = input.days.find((item) => item.ymd === cell.ymd);
    const quotaLeft = row.inPackageMenu;
    const dayFull = row.inPackageMenu && day ? packageCount(seats, row.blockCode, cell.ymd) >= row.dayCap : false;
    const asPackage = Boolean(row.inPackageMenu && !dayFull);
    if (!asPackage && quotaLeft && dayFull && !cell.confirmedPaid && !confirmedPaid) {
      asks.push({ kind: "addAsPaid", procedureCode: row.code, ymd: cell.ymd, qty: 1 });
      continue;
    }
    if (cell.time && input.paidPlacementMode === "DAY_TIME_MANUAL" && !input.windows.includes(cell.time)) {
      misses.push({
        procedureCode: row.code,
        procedureName: row.name,
        inPackage: false,
        paidOnly: true,
        packageContinueAvailable: false,
        days: [{ ymd: cell.ymd, reason: "time_not_offered" }],
      });
      continue;
    }
    const verdict = dayVerdict({
      ymd: cell.ymd,
      day,
      row,
      seats,
      asPackage,
      checkoutAllowed,
    });
    if (verdict) {
      misses.push({
        procedureCode: row.code,
        procedureName: row.name,
        inPackage: asPackage,
        paidOnly: !asPackage,
        packageContinueAvailable: false,
        days: [missDay(row, cell.ymd, verdict, seats)],
      });
      continue;
    }
    const time = cell.time && timeAllowed(input, cell.ymd, cell.time) ? cell.time : nextTime(input, seats, cell.ymd);
    if (!time) continue;
    const seat = pushSeat(seats, row, cell.ymd, time, asPackage, `new:${row.code}:${cell.ymd}:click`);
    placed.push({
      orderId: seat.orderId,
      procedureCode: row.code,
      ymd: cell.ymd,
      time,
      cabin: seat.cabin,
      staff: seat.staff,
      inPackage: asPackage,
      source: "manual",
      actionSource: "click",
    });
  }

  for (const add of request.unplacedPaidAdds ?? []) {
    const row = catalogOf(input, add.procedureCode);
    const miss = misses.find((item) => item.procedureCode === add.procedureCode);
    if (!row || !miss) continue;
    if (!add.confirmed && !confirmedPaid) {
      asks.push({ kind: "addAsPaid", procedureCode: row.code, qty: miss.days.length });
      continue;
    }
    const targets = miss.days.filter((day) => !add.ymd || day.ymd === add.ymd);
    for (const target of targets) {
      const day = input.days.find((item) => item.ymd === target.ymd);
      const verdict = dayVerdict({ ymd: target.ymd, day, row, seats, asPackage: false, checkoutAllowed: false });
      if (verdict && verdict !== "day_full") continue;
      const time = nextTime(input, seats, target.ymd);
      if (!time) continue;
      const seat = pushSeat(seats, row, target.ymd, time, false, `new:${row.code}:${target.ymd}:paid`);
      placed.push({
        orderId: seat.orderId,
        procedureCode: row.code,
        ymd: target.ymd,
        time,
        cabin: seat.cabin,
        staff: seat.staff,
        inPackage: false,
        source: "auto",
        actionSource: "autoplan",
      });
    }
  }

  for (const extra of request.unplacedPackageContinue ?? []) {
    const row = catalogOf(input, extra.procedureCode);
    const miss = misses.find((item) => item.procedureCode === extra.procedureCode);
    if (!row || !miss?.packageContinueAvailable) continue;
    const after = miss.days[miss.days.length - 1]?.ymd ?? input.todayYmd;
    for (const day of input.days.filter((item) => !item.checkout && item.ymd > after)) {
      const verdict = dayVerdict({ ymd: day.ymd, day, row, seats, asPackage: true, checkoutAllowed: false });
      if (verdict) continue;
      const time = nextTime(input, seats, day.ymd);
      if (!time) continue;
      const seat = pushSeat(seats, row, day.ymd, time, true, `new:${row.code}:${day.ymd}:free`);
      placed.push({
        orderId: seat.orderId,
        procedureCode: row.code,
        ymd: day.ymd,
        time,
        cabin: seat.cabin,
        staff: seat.staff,
        inPackage: true,
        source: "auto",
        actionSource: "autoplan",
      });
      break;
    }
  }

  return { version: input.version, stale: false, asks, placed, cancelled, moved, misses, keptOld, seats };
}

export function consecutiveSeriesDays(seats: readonly V3Seat[], seriesId: string): number {
  const days = seats
    .filter((seat) => seat.seriesId === seriesId)
    .map((seat) => seat.ymd)
    .filter((value, index, all) => all.indexOf(value) === index)
    .sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const ymd of days) {
    if (prev && dayNumber(ymd) - dayNumber(prev) === 1) run += 1;
    else run = 1;
    best = Math.max(best, run);
    prev = ymd;
  }
  return best;
}

/** Days and windows that keep series rhythm, day caps, and checkout rules. */
export function legalMoveTargets(
  input: V3PlanInput,
  orderId: string,
): Array<{ ymd: string; time: string }> {
  const seat = input.seats.find((row) => row.orderId === orderId);
  if (!seat || seat.started) return [];
  const slots: Array<{ ymd: string; time: string }> = [];
  for (const day of input.days) {
    if (day.ymd < input.todayYmd || day.closed) continue;
    for (const time of offeredWindows(input, day.ymd)) {
      const plan = planAssignV3(input, { moves: [{ orderId, toYmd: day.ymd, time }] });
      if (plan.moved.some((row) => row.orderId === orderId && row.ymd === day.ymd && row.time === time)) {
        slots.push({ ymd: day.ymd, time });
      }
    }
  }
  return slots;
}

/** Replacement is judged on its own body part, never the predecessor's. */
export function replacementContraindicated(row: V3CatalogRow, bodyPart: string | null): boolean {
  return contraindicated(row, bodyPart);
}
