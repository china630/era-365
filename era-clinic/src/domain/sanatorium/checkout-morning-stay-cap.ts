import {
  bakuDateKey,
  bakuDayBounds,
  bakuHourMinute,
  parseBakuDateTime,
  todayBakuYmd,
} from "@/lib/baku-day";
import { alignDurationToSlotMinutes } from "@/domain/settings/scheduling-settings";
import { isCheckoutMorningSoftEligible } from "@/domain/sanatorium/checkout-morning";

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

export type CheckoutMorningStayCapCtx = {
  active: boolean;
  pastCutoff: boolean;
  finishByMs: number;
  dayStartHour: number;
  slotMinutes: number;
};

export async function loadCheckoutMorningStayCapCtx(
  endsOn: Date | null,
  closedDays: readonly string[],
  now: Date = new Date(),
): Promise<CheckoutMorningStayCapCtx | null> {
  if (!endsOn) return null;
  const checkoutYmd = bakuDateKey(endsOn);
  const today = todayBakuYmd(now);
  if (!isCheckoutCivilDay(today, checkoutYmd)) return null;
  if (
    !isCheckoutMorningSoftEligible({
      checkoutYmd,
      todayYmd: today,
      closedDays,
    })
  ) {
    return null;
  }
  const finishBy = resolveCheckoutMorningFinishAt(endsOn, checkoutYmd);
  const { getSchedulingSettings, getTenantWorkHours } = await import(
    "@/domain/settings/scheduling-settings"
  );
  const [scheduling, workHours] = await Promise.all([
    getSchedulingSettings(),
    getTenantWorkHours(),
  ]);
  return {
    active: true,
    pastCutoff: now.getTime() >= finishBy.getTime(),
    finishByMs: finishBy.getTime(),
    dayStartHour: workHours.dayStartHour,
    slotMinutes: scheduling.schedulingSlotMinutes,
  };
}

export async function remainingCheckoutMorningSlotQty(
  episodeId: string,
  procedureCode: string,
  endsOn: Date,
  closedDays: readonly string[],
  now: Date = new Date(),
): Promise<number> {
  const ctx = await loadCheckoutMorningStayCapCtx(endsOn, closedDays, now);
  if (!ctx?.active || ctx.pastCutoff) return 0;
  const checkoutYmd = bakuDateKey(endsOn);
  const { prisma } = await import("@/lib/prisma");
  const { start, end } = bakuDayBounds(checkoutYmd);
  const pt = await prisma.procedureType.findFirst({
    where: { code: procedureCode },
    select: { durationMin: true },
  });
  const occupied = await prisma.procedureOrder.count({
    where: {
      clinicalEpisodeId: episodeId,
      procedureCode,
      status: {
        in: ["SCHEDULED", "CHECKED_IN", "COMPLETED", "NO_SHOW", "PENDING_PAY"],
      },
      scheduledAt: { gte: start, lt: end },
    },
  });
  return maxCheckoutMorningProcedureAdds({
    now,
    finishBy: new Date(ctx.finishByMs),
    dayStartHour: ctx.dayStartHour,
    durationMin: pt?.durationMin ?? 30,
    slotMinutes: ctx.slotMinutes,
    occupiedOnCheckout: occupied,
  });
}