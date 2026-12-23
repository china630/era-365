import { addBakuDays, bakuDateKey, bakuHourMinute } from "@/lib/baku-day";

/** Client-safe default for the first-save start dialog (no server settings imports). */
export function defaultSaxlaDialogStart(input: {
  now: Date;
  dayStartHour: number;
  dayEndHour: number;
}): { ymd: string; hour: number } {
  const nowHour = bakuHourMinute(input.now).hour;
  let hour = nowHour;
  let ymd = bakuDateKey(input.now);
  if (hour < input.dayStartHour) hour = input.dayStartHour;
  if (hour >= input.dayEndHour) {
    ymd = addBakuDays(ymd, 1);
    hour = input.dayStartHour;
  }
  return { ymd, hour };
}