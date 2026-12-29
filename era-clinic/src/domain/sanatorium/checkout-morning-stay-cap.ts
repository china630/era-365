import { addBakuDays, bakuDateKey, bakuDayBounds, todayBakuYmd } from "@/lib/baku-day";
import { isCheckoutMorningSoftEligible } from "@/domain/sanatorium/checkout-morning";
import {
  type CheckoutMorningStayCapCtx,
  maxCheckoutMorningProcedureAdds,
  resolveCheckoutMorningDurationMin,
  resolveCheckoutMorningFinishAt,
} from "@/domain/sanatorium/checkout-morning-stay-cap.pure";

export type { CheckoutMorningStayCapCtx } from "@/domain/sanatorium/checkout-morning-stay-cap.pure";
export {
  CHECKOUT_MORNING_DEFAULT_DURATION_MIN,
  checkoutMorningGrossSlotMax,
  isCheckoutCivilDay,
  maxCheckoutMorningProcedureAdds,
  resolveCheckoutMorningDurationMin,
  resolveCheckoutMorningFinishAt,
} from "@/domain/sanatorium/checkout-morning-stay-cap.pure";

export async function loadCheckoutMorningStayCapCtx(
  endsOn: Date | null,
  closedDays: readonly string[],
  now: Date = new Date(),
): Promise<CheckoutMorningStayCapCtx | null> {
  if (!endsOn) return null;
  const checkoutYmd = bakuDateKey(endsOn);
  const today = todayBakuYmd(now);
  if (today !== checkoutYmd) return null;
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
    durationMin: resolveCheckoutMorningDurationMin(pt?.durationMin),
    slotMinutes: ctx.slotMinutes,
    occupiedOnCheckout: occupied,
  });
}