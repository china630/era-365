/**
 * Place-of-stay filing clock.
 * Default is Migration Code art. 21.2: 15 calendar days from arrival in Azerbaijan.
 * Art. 21.9 (5 working days after a change of address) is chosen in settings, not hard-coded.
 */

export const DEFAULT_REGISTRATION_DEADLINE_DAYS = 15;
export const DEFAULT_REGISTRATION_DEADLINE_KIND = "calendar" as const;

export type DeadlineKind = "calendar" | "working";

export type DeadlineResult = {
  dueYmd: string;
  daysLeft: number;
  overdue: boolean;
  /** True when a date used the Mon–Fri fallback because the production calendar had no row. */
  usedFallbackCalendar: boolean;
};

const YMD = /^(\d{4})-(\d{2})-(\d{2})$/;

export function addCalendarDays(ymd: string, days: number): string {
  const match = YMD.exec(ymd);
  if (!match) throw new Error("Invalid date");
  const cursor = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  cursor.setUTCDate(cursor.getUTCDate() + days);
  return cursor.toISOString().slice(0, 10);
}

export function calendarDaysBetween(fromYmd: string, toYmd: string): number {
  const from = YMD.exec(fromYmd);
  const to = YMD.exec(toYmd);
  if (!from || !to) throw new Error("Invalid date");
  const a = Date.UTC(Number(from[1]), Number(from[2]) - 1, Number(from[3]));
  const b = Date.UTC(Number(to[1]), Number(to[2]) - 1, Number(to[3]));
  return Math.round((b - a) / 86_400_000);
}

/** Weekend fallback when the hub calendar has no row. Sunday = 0. */
export function weekdayIsWorking(ymd: string): boolean {
  const match = YMD.exec(ymd);
  if (!match) return false;
  const dow = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))).getUTCDay();
  return dow !== 0 && dow !== 6;
}

function workingOn(
  ymd: string,
  calendar: ReadonlyMap<string, boolean> | null,
): { working: boolean; fallback: boolean } {
  if (calendar && calendar.has(ymd)) {
    return { working: calendar.get(ymd) === true, fallback: false };
  }
  return { working: weekdayIsWorking(ymd), fallback: true };
}

function clampDays(days: number): number {
  if (!Number.isFinite(days)) return DEFAULT_REGISTRATION_DEADLINE_DAYS;
  const whole = Math.trunc(days);
  if (whole < 1) return 1;
  if (whole > 90) return 90;
  return whole;
}

/**
 * Due date is `days` after the anchor (country entry, or the stay check-in when entry is unknown).
 * The anchor day itself is not counted. daysLeft is 0 on the due date and negative when overdue.
 */
export function registrationDeadline(input: {
  anchorYmd: string;
  todayYmd: string;
  days: number;
  kind: DeadlineKind;
  /** Production calendar (clinic/hotel hub). Null uses Mon–Fri for every working day. */
  workingDays?: ReadonlyMap<string, boolean> | null;
}): DeadlineResult {
  const days = clampDays(input.days);
  const calendar = input.workingDays ?? null;
  let usedFallbackCalendar = false;

  if (input.kind === "calendar") {
    const dueYmd = addCalendarDays(input.anchorYmd, days);
    const daysLeft = calendarDaysBetween(input.todayYmd, dueYmd);
    return { dueYmd, daysLeft, overdue: daysLeft < 0, usedFallbackCalendar: false };
  }

  let cursor = input.anchorYmd;
  let counted = 0;
  while (counted < days) {
    cursor = addCalendarDays(cursor, 1);
    const day = workingOn(cursor, calendar);
    if (day.fallback) usedFallbackCalendar = true;
    if (day.working) counted += 1;
    if (counted > 400) break;
  }
  const dueYmd = cursor;

  let daysLeft = 0;
  if (input.todayYmd === dueYmd) {
    daysLeft = 0;
  } else if (input.todayYmd < dueYmd) {
    let walk = input.todayYmd;
    while (walk < dueYmd) {
      walk = addCalendarDays(walk, 1);
      const day = workingOn(walk, calendar);
      if (day.fallback) usedFallbackCalendar = true;
      if (day.working) daysLeft += 1;
    }
  } else {
    let walk = dueYmd;
    while (walk < input.todayYmd) {
      walk = addCalendarDays(walk, 1);
      const day = workingOn(walk, calendar);
      if (day.fallback) usedFallbackCalendar = true;
      if (day.working) daysLeft -= 1;
    }
  }
  return { dueYmd, daysLeft, overdue: daysLeft < 0, usedFallbackCalendar };
}
