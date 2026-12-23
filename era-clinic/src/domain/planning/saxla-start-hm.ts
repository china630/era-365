import { addBakuDays, bakuDateKey, bakuHourMinute, parseBakuDateTime } from "@/lib/baku-day";

export type SaxlaHm = { hour: number; minute: number };

export type SaxlaClinicDay = {
  ymd: string;
  working: boolean;
  startHour: number;
  endHour: number;
};

function nextWorkingFrom(days: SaxlaClinicDay[] | undefined, fromYmd: string): string | null {
  if (!days?.length) return null;
  for (const day of days) {
    if (day.ymd >= fromYmd && day.working) return day.ymd;
  }
  return null;
}

/** Round wall clock up to the next half hour (14:00→14:30, 14:35→15:00). */
export function saxlaHalfHourCeil(now: Date): SaxlaHm {
  const parts = bakuHourMinute(now) as { hour: number; minute: number; second?: number };
  const { hour, minute } = parts;
  const sec = parts.second ?? 0;
  if (minute === 0 && sec === 0) {
    return { hour, minute: 30 };
  }
  if (minute === 30 && sec === 0) {
    return { hour: Math.min(23, hour + 1), minute: 0 };
  }
  if (minute < 30) {
    return { hour, minute: 30 };
  }
  return { hour: Math.min(23, hour + 1), minute: 0 };
}

export function formatSaxlaHm(hm: SaxlaHm): string {
  return `${String(hm.hour).padStart(2, "0")}:${String(hm.minute).padStart(2, "0")}`;
}

export function parseSaxlaHm(raw: string): SaxlaHm | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(raw.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return null;
  if (minute !== 0 && minute !== 30) return null;
  return { hour, minute };
}

export function saxlaHmToMinutes(hm: SaxlaHm): number {
  return hm.hour * 60 + hm.minute;
}

export function saxlaHmFromAudit(payload: {
  startHm?: unknown;
  startHour?: unknown;
  startMinute?: unknown;
}): SaxlaHm | null {
  if (typeof payload.startHm === "string") {
    const parsed = parseSaxlaHm(payload.startHm);
    if (parsed) return parsed;
  }
  if (typeof payload.startHour === "number" && Number.isInteger(payload.startHour)) {
    const hour = payload.startHour;
    if (hour < 0 || hour > 23) return null;
    const minute = payload.startMinute === 30 ? 30 : 0;
    return { hour, minute };
  }
  return null;
}

function clinicDayWindow(
  days: SaxlaClinicDay[] | undefined,
  ymd: string,
  fallbackStart: number,
  fallbackEnd: number,
): { startHour: number; endHour: number; working: boolean } {
  const row = days?.find((d) => d.ymd === ymd);
  if (row) {
    return { startHour: row.startHour, endHour: row.endHour, working: row.working };
  }
  return { startHour: fallbackStart, endHour: fallbackEnd, working: true };
}

function hmBeforeOpen(hm: SaxlaHm, startHour: number): boolean {
  return saxlaHmToMinutes(hm) < startHour * 60;
}

function hmAtOrAfterClose(hm: SaxlaHm, endHour: number): boolean {
  return saxlaHmToMinutes(hm) >= endHour * 60;
}

function openHmForDay(
  days: SaxlaClinicDay[] | undefined,
  ymd: string,
  fallbackStart: number,
  fallbackEnd: number,
): SaxlaHm {
  const win = clinicDayWindow(days, ymd, fallbackStart, fallbackEnd);
  return { hour: win.startHour, minute: 0 };
}

/** First-save dialog default (half-hour steps, clinic calendar when `days` provided). */
export function defaultSaxlaDialogStart(input: {
  now: Date;
  dayStartHour: number;
  dayEndHour: number;
  days?: SaxlaClinicDay[];
}): { ymd: string; hour: number; minute: number } {
  let ymd = bakuDateKey(input.now);
  let hm = saxlaHalfHourCeil(input.now);
  for (let guard = 0; guard < 14; guard += 1) {
    const win = clinicDayWindow(input.days, ymd, input.dayStartHour, input.dayEndHour);
    if (!win.working) {
      const next =
        nextWorkingFrom(input.days, ymd) ?? nextWorkingFrom(input.days, addBakuDays(ymd, 1)) ?? addBakuDays(ymd, 1);
      ymd = next;
      hm = openHmForDay(input.days, ymd, input.dayStartHour, input.dayEndHour);
      continue;
    }
    if (hmBeforeOpen(hm, win.startHour)) {
      hm = openHmForDay(input.days, ymd, input.dayStartHour, input.dayEndHour);
    }
    if (hmAtOrAfterClose(hm, win.endHour)) {
      const next =
        nextWorkingFrom(input.days, addBakuDays(ymd, 1)) ?? addBakuDays(ymd, 1);
      ymd = next;
      hm = openHmForDay(input.days, ymd, input.dayStartHour, input.dayEndHour);
      continue;
    }
    break;
  }
  return { ymd, hour: hm.hour, minute: hm.minute };
}

/** Audit + later-day scan: chosen dialog hm, else prior audit, else today's search hm. */
export function saxlaRememberAndSearchClock(input: {
  rawExplicit: Date | null;
  chosenHm: SaxlaHm | null;
  priorHm: SaxlaHm | null;
  startAt: Date;
}): { rememberedHm: SaxlaHm; searchHm: SaxlaHm; rememberedStartHm: string; searchStartHm: string } {
  const searchHm = bakuHourMinute(input.startAt) as SaxlaHm;
  const rememberedHm =
    input.chosenHm ??
    (input.rawExplicit && !Number.isNaN(input.rawExplicit.getTime())
      ? (bakuHourMinute(input.rawExplicit) as SaxlaHm)
      : null) ??
    input.priorHm ??
    searchHm;
  return {
    rememberedHm,
    searchHm,
    rememberedStartHm: formatSaxlaHm(rememberedHm),
    searchStartHm: formatSaxlaHm(searchHm),
  };
}

export function clampSaxlaStartNotInPast(startAt: Date, now: Date): Date {
  const startYmd = bakuDateKey(startAt);
  if (startYmd !== bakuDateKey(now)) return startAt;
  const floor = parseBakuDateTime(startYmd, formatSaxlaHm(saxlaHalfHourCeil(now)));
  return startAt.getTime() < floor.getTime() ? floor : startAt;
}

/** Later Saxla when the dialog is not shown again. */
export function saxlaRepeatClock(input: {
  now: Date;
  rememberedHm: SaxlaHm | null;
  dayStartHour: number;
  dayEndHour: number;
  days?: SaxlaClinicDay[];
}): Date {
  const nowYmd = bakuDateKey(input.now);
  const nowMin = saxlaHmToMinutes(bakuHourMinute(input.now) as SaxlaHm);
  const ceil = saxlaHalfHourCeil(input.now);
  let ymd = nowYmd;
  let hm: SaxlaHm;

  if (input.rememberedHm) {
    const remMin = saxlaHmToMinutes(input.rememberedHm);
    hm = nowMin < remMin ? input.rememberedHm : ceil;
  } else {
    hm = ceil;
  }

  let win = clinicDayWindow(input.days, ymd, input.dayStartHour, input.dayEndHour);
  const nowPastClose = hmAtOrAfterClose(bakuHourMinute(input.now) as SaxlaHm, win.endHour) || !win.working;

  if (nowPastClose && input.rememberedHm) {
    const next = nextWorkingFrom(input.days, addBakuDays(nowYmd, 1)) ?? addBakuDays(nowYmd, 1);
    ymd = next;
    hm = input.rememberedHm;
    win = clinicDayWindow(input.days, ymd, input.dayStartHour, input.dayEndHour);
    if (!win.working) {
      const later = nextWorkingFrom(input.days, ymd) ?? ymd;
      ymd = later;
    }
    return parseBakuDateTime(ymd, formatSaxlaHm(hm));
  }

  if (!win.working) {
    ymd = nextWorkingFrom(input.days, ymd) ?? addBakuDays(ymd, 1);
    hm = openHmForDay(input.days, ymd, input.dayStartHour, input.dayEndHour);
  } else {
    if (hmBeforeOpen(hm, win.startHour)) {
      hm = openHmForDay(input.days, ymd, input.dayStartHour, input.dayEndHour);
    }
    if (hmAtOrAfterClose(hm, win.endHour)) {
      ymd = nextWorkingFrom(input.days, addBakuDays(ymd, 1)) ?? addBakuDays(ymd, 1);
      hm = input.rememberedHm ?? openHmForDay(input.days, ymd, input.dayStartHour, input.dayEndHour);
    }
  }

  return parseBakuDateTime(ymd, formatSaxlaHm(hm));
}

/** Half-hour start options between clinic open and close. */
export function saxlaHalfHourStartOptions(dayStartHour: number, dayEndHour: number): string[] {
  const out: string[] = [];
  for (let hour = dayStartHour; hour < dayEndHour; hour += 1) {
    out.push(formatSaxlaHm({ hour, minute: 0 }));
    if (hour * 60 + 30 < dayEndHour * 60) {
      out.push(formatSaxlaHm({ hour, minute: 30 }));
    }
  }
  return out;
}