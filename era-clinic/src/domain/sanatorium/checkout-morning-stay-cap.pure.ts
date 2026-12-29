import {
  bakuDateKey,
  bakuHourMinute,
  parseBakuDateTime,
} from "@/lib/baku-day";

/** Same fallback as server `remainingCheckoutMorningSlotQty` when `ProcedureType` is missing. */
export const CHECKOUT_MORNING_DEFAULT_DURATION_MIN = 30;

export function resolveCheckoutMorningDurationMin(
  durationMin?: number | null,
): number {
  if (durationMin == null || !Number.isFinite(durationMin) || durationMin < 1) {
    return CHECKOUT_MORNING_DEFAULT_DURATION_MIN;
  }
  return Math.floor(durationMin);
}

function alignDurationToSlotMinutes(durationMin: number, slotMinutes: number): number {
  const slot = Math.max(1, Math.floor(slotMinutes));
  const raw = Math.max(1, Math.floor(Number(durationMin) || 0));
  return Math.ceil(raw / slot) * slot;
}

/**
 * Latest time a procedure may end on checkout morning.
 * Default civil noon; earlier when the episode's endsOn encodes a real departure time that day.
 */
export function resolveCheckoutMorningFinishAt(endsOn: Date, checkoutYmd: string): Date {
  const noon = parseBakuDateTime(checkoutYmd, "12:00");
  if (bakuDateKey(endsOn) !== checkoutYmd) return noon;
  const hm = bakuHourMinute(endsOn);
  if (hm.hour === 0 && hm.minute === 0) return noon;
  const atDeparture = parseBakuDateTime(
    checkoutYmd,
    `${String(hm.hour).padStart(2, "0")}:${String(hm.minute).padStart(2, "0")}`,
  );
  return atDeparture.getTime() <= noon.getTime() ? atDeparture : noon;
}

export function isCheckoutCivilDay(
  todayYmd: string,
  checkoutYmd: string | null | undefined,
): boolean {
  return Boolean(checkoutYmd && todayYmd === checkoutYmd);
}

/** How many more procedures of this code may still fit before checkout finish time. */
export function maxCheckoutMorningProcedureAdds(opts: {
  now: Date;
  finishBy: Date;
  dayStartHour: number;
  durationMin: number;
  slotMinutes: number;
  occupiedOnCheckout: number;
}): number {
  if (opts.now.getTime() >= opts.finishBy.getTime()) return 0;
  const dayStart = parseBakuDateTime(
    bakuDateKey(opts.finishBy),
    `${String(opts.dayStartHour).padStart(2, "0")}:00`,
  );
  const searchStart = new Date(Math.max(opts.now.getTime(), dayStart.getTime()));
  const windowMs = opts.finishBy.getTime() - searchStart.getTime();
  if (windowMs <= 0) return 0;
  const slotMin = alignDurationToSlotMinutes(opts.durationMin, opts.slotMinutes);
  const perMs = slotMin * 60_000;
  const fit = Math.floor(windowMs / perMs);
  return Math.max(0, fit - Math.max(0, Math.floor(opts.occupiedOnCheckout)));
}

/** Gross slot budget on checkout morning (occupied seats subtracted in stay-seat-usage). */
export function checkoutMorningGrossSlotMax(
  cap: CheckoutMorningStayCapCtx | null | undefined,
  durationMin: number,
  now: Date = new Date(),
): number {
  if (!cap?.active || cap.pastCutoff) return 0;
  return maxCheckoutMorningProcedureAdds({
    now,
    finishBy: new Date(cap.finishByMs),
    dayStartHour: cap.dayStartHour,
    durationMin: resolveCheckoutMorningDurationMin(durationMin),
    slotMinutes: cap.slotMinutes,
    occupiedOnCheckout: 0,
  });
}

export type CheckoutMorningStayCapCtx = {
  active: boolean;
  pastCutoff: boolean;
  finishByMs: number;
  dayStartHour: number;
  slotMinutes: number;
};