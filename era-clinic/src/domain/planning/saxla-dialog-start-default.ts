import { addBakuDays, bakuDateKey, bakuHourMinute } from "@/lib/baku-day";

/** Round wall clock up to the next whole hour (14:35→15, 14:00→14). */
export function saxlaDialogHourCeil(now: Date): number {
  const hm = bakuHourMinute(now);
  return hm.minute > 0 ? Math.min(23, hm.hour + 1) : hm.hour;
}

/** Client-safe default for the first-save start dialog (no server settings imports). */
export function defaultSaxlaDialogStart(input: {
  now: Date;
  dayStartHour: number;
  dayEndHour: number;
}): { ymd: string; hour: number } {
  let hour = saxlaDialogHourCeil(input.now);
  let ymd = bakuDateKey(input.now);
  if (hour < input.dayStartHour) hour = input.dayStartHour;
  if (hour >= input.dayEndHour) {
    ymd = addBakuDays(ymd, 1);
    hour = input.dayStartHour;
  }
  return { ymd, hour };
}