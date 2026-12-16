/**
 * GMS working window. The weekday table is hotel settings from the database.
 * DEFAULT_GMS_SERVICE_HOURS is only the initial value before the hotel saves.
 */

export const GMS_WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type GmsWeekday = (typeof GMS_WEEKDAYS)[number];

export type GmsDayWindow = {
  enabled: boolean;
  /** HH:MM, inclusive. */
  start: string;
  /** HH:MM, exclusive. */
  end: string;
};

export type GmsServiceHours = {
  checkEnabled: boolean;
  timeZone: string;
  days: Record<GmsWeekday, GmsDayWindow>;
};

export type GmsWindowAssessment = {
  checkEnabled: boolean;
  open: boolean;
  outside: boolean;
  timeZone: string;
  nextOpenLabel: string | null;
  nextOpenWeekday: GmsWeekday | null;
};

const WEEKDAY_FROM_SHORT: Record<string, GmsWeekday> = {
  Mon: "mon",
  Tue: "tue",
  Wed: "wed",
  Thu: "thu",
  Fri: "fri",
  Sat: "sat",
  Sun: "sun",
};

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Initial row only. Runtime checks use the saved hotel row. */
export const DEFAULT_GMS_SERVICE_HOURS: GmsServiceHours = {
  checkEnabled: true,
  timeZone: "Asia/Baku",
  days: {
    mon: { enabled: true, start: "09:00", end: "18:00" },
    tue: { enabled: true, start: "09:00", end: "18:00" },
    wed: { enabled: true, start: "09:00", end: "18:00" },
    thu: { enabled: true, start: "09:00", end: "18:00" },
    fri: { enabled: true, start: "09:00", end: "18:00" },
    sat: { enabled: true, start: "09:00", end: "13:00" },
    sun: { enabled: false, start: "09:00", end: "13:00" },
  },
};

export function timeZoneSupported(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date(0));
    return true;
  } catch {
    return false;
  }
}

function minutes(hhmm: string): number | null {
  const match = HHMM.exec(hhmm);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function dayOrDefault(value: unknown, fallback: GmsDayWindow): GmsDayWindow {
  if (!value || typeof value !== "object") return { ...fallback };
  const row = value as { enabled?: unknown; start?: unknown; end?: unknown };
  const start = typeof row.start === "string" && minutes(row.start) != null ? row.start : fallback.start;
  const end = typeof row.end === "string" && minutes(row.end) != null ? row.end : fallback.end;
  return { enabled: row.enabled === true, start, end };
}

/** Keep a saved schedule. Fill only missing or invalid pieces from the initial defaults. */
export function normalizeGmsServiceHours(input: unknown): GmsServiceHours {
  const raw = input && typeof input === "object" ? (input as Partial<GmsServiceHours>) : {};
  const requestedZone = typeof raw.timeZone === "string" ? raw.timeZone.trim() : "";
  const timeZone = requestedZone && timeZoneSupported(requestedZone) ? requestedZone : DEFAULT_GMS_SERVICE_HOURS.timeZone;
  const days = {} as Record<GmsWeekday, GmsDayWindow>;
  const rawDays: Partial<Record<GmsWeekday, unknown>> =
    raw.days && typeof raw.days === "object" ? raw.days : {};
  for (const key of GMS_WEEKDAYS) {
    days[key] = dayOrDefault(rawDays[key], DEFAULT_GMS_SERVICE_HOURS.days[key]);
  }
  return {
    checkEnabled: raw.checkEnabled !== false,
    timeZone,
    days,
  };
}

export function serviceHoursFromStored(row: {
  serviceHoursCheck: boolean;
  serviceTimeZone: string;
  serviceHoursJson: string;
} | null): GmsServiceHours {
  if (!row) return DEFAULT_GMS_SERVICE_HOURS;
  let days: unknown = null;
  try {
    days = JSON.parse(row.serviceHoursJson) as unknown;
  } catch {
    days = null;
  }
  return normalizeGmsServiceHours({
    checkEnabled: row.serviceHoursCheck,
    timeZone: row.serviceTimeZone,
    days,
  });
}

type Zoned = { weekday: GmsWeekday; ymd: string; minutes: number };

function partBag(instant: Date, timeZone: string): Record<string, string> {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const bag: Record<string, string> = {};
  for (const part of fmt.formatToParts(instant)) bag[part.type] = part.value;
  return bag;
}

function zonedParts(instant: Date, timeZone: string): Zoned {
  const bag = partBag(instant, timeZone);
  let hour = Number(bag.hour);
  if (hour === 24) hour = 0;
  return {
    weekday: WEEKDAY_FROM_SHORT[bag.weekday] ?? "mon",
    ymd: `${bag.year}-${bag.month}-${bag.day}`,
    minutes: hour * 60 + Number(bag.minute),
  };
}

function zoneOffsetMinutes(instant: Date, timeZone: string): number {
  const bag = partBag(instant, timeZone);
  let hour = Number(bag.hour);
  if (hour === 24) hour = 0;
  const asUtc = Date.UTC(
    Number(bag.year),
    Number(bag.month) - 1,
    Number(bag.day),
    hour,
    Number(bag.minute),
    Number(bag.second),
  );
  return Math.round((asUtc - instant.getTime()) / 60_000);
}

function zonedInstant(ymd: string, hhmm: string, timeZone: string): Date {
  const [year, month, day] = ymd.split("-").map(Number);
  const [hour, minute] = hhmm.split(":").map(Number);
  const utcGuess = new Date(Date.UTC(year, month - 1, day, hour, minute, 0));
  const offset = zoneOffsetMinutes(utcGuess, timeZone);
  const corrected = new Date(utcGuess.getTime() - offset * 60_000);
  const second = zoneOffsetMinutes(corrected, timeZone);
  if (second === offset) return corrected;
  return new Date(utcGuess.getTime() - second * 60_000);
}

function addCalendarDays(ymd: string, days: number): string {
  const [year, month, day] = ymd.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utc.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function windowMinutes(day: GmsDayWindow): { start: number; end: number } | null {
  const start = minutes(day.start);
  const end = minutes(day.end);
  if (!day.enabled || start == null || end == null || end <= start) return null;
  return { start, end };
}

/**
 * `schedule` is the hotel row (or the initial default when the hotel has not saved one).
 * `at` is an absolute instant. The weekday and clock are read in `schedule.timeZone`.
 */
export function assessGmsWindow(schedule: GmsServiceHours, at: Date): GmsWindowAssessment {
  const hours = normalizeGmsServiceHours(schedule);
  const here = zonedParts(at, hours.timeZone);
  const today = windowMinutes(hours.days[here.weekday]);
  const openNow = Boolean(today && here.minutes >= today.start && here.minutes < today.end);
  if (!hours.checkEnabled || openNow) {
    return {
      checkEnabled: hours.checkEnabled,
      open: true,
      outside: false,
      timeZone: hours.timeZone,
      nextOpenLabel: null,
      nextOpenWeekday: null,
    };
  }
  for (let step = 0; step < 8; step += 1) {
    const ymd = addCalendarDays(here.ymd, step);
    const probe = zonedInstant(ymd, "12:00", hours.timeZone);
    const weekday = zonedParts(probe, hours.timeZone).weekday;
    const span = windowMinutes(hours.days[weekday]);
    if (!span) continue;
    const opens = zonedInstant(ymd, hours.days[weekday].start, hours.timeZone);
    if (opens.getTime() > at.getTime()) {
      return {
        checkEnabled: true,
        open: false,
        outside: true,
        timeZone: hours.timeZone,
        nextOpenLabel: `${ymd} ${hours.days[weekday].start}`,
        nextOpenWeekday: weekday,
      };
    }
  }
  return {
    checkEnabled: true,
    open: false,
    outside: true,
    timeZone: hours.timeZone,
    nextOpenLabel: null,
    nextOpenWeekday: null,
  };
}

/** A closed window never drops queued applications or drafts. */
export function holdQueueAcrossClosedWindow<T>(rows: T[]): T[] {
  return rows;
}

export function isQuietPortalFailure(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const status = "status" in err ? Number((err as { status?: number }).status) : NaN;
  const message = err instanceof Error ? err.message.toLowerCase() : "";
  if (status >= 500) return true;
  return (
    message.includes("timeout") ||
    message.includes("timed out") ||
    message.includes("empty") ||
    message.includes("network") ||
    message.includes("fetch")
  );
}

/** Outside the saved window, a timeout or a missing email code is not an incident. */
export function twoFactorFailureTone(
  outside: boolean,
  kind: "timeout" | "missing_code" | "field",
): "info" | "error" {
  if (kind === "missing_code") return "info";
  if (kind === "field") return "error";
  return outside ? "info" : "error";
}
