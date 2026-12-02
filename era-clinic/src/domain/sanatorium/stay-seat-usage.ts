/**
 * Unified stay-day headcount for one procedure code on the assign card.
 * Package (blue) + unpaid/paid extras (red/amber) share one stay-tail ceiling.
 *
 * Cap is the free day-buckets in the stay tail (today…checkout−1), not
 * “total live seats ever ≤ remaining calendar days”. Past seats outside the
 * tail do not burn future capacity. Checkout morning is a separate soft bucket
 * (guest must agree via ask).
 */

export type StaySeatParts = {
  packageFact?: number;
  /** Package draft delta still awaiting Saxla (goal − fact hole). */
  packageDraft?: number;
  unpaidExtra?: number;
  paidExtra?: number;
};

function nonNegInt(v?: number): number {
  if (v == null || !Number.isFinite(v)) return 0;
  return Math.max(0, Math.floor(v));
}

/** Total seats counting toward staySeatMax for one procedure code. */
export function staySeatHeadcount(parts: StaySeatParts): number {
  return (
    nonNegInt(parts.packageFact) +
    nonNegInt(parts.packageDraft) +
    nonNegInt(parts.unpaidExtra) +
    nonNegInt(parts.paidExtra)
  );
}

export function exceedsStaySeatMax(headcount: number, staySeatMax: number): boolean {
  return staySeatHeadcount({ packageFact: headcount }) > nonNegInt(staySeatMax);
}

/** True when current headcount already at/over the stay ceiling (no further +). */
export function atStaySeatCap(headcount: number, staySeatMax: number): boolean {
  return staySeatHeadcount({ packageFact: headcount }) >= nonNegInt(staySeatMax);
}

/** True when adding `add` seats would stay within staySeatMax. */
export function canAddStaySeats(
  headcountBefore: number,
  add: number,
  staySeatMax: number,
): boolean {
  const addN = nonNegInt(add);
  if (addN < 1) return true;
  return !exceedsStaySeatMax(headcountBefore + addN, staySeatMax);
}

/**
 * Max total goal for a code: seats already outside the tail keep their count,
 * plus one seat per working day in the tail, plus optional checkout-morning bucket.
 */
export function maxStayGoalQty(opts: {
  assignedQty: number;
  seatsInHorizon: number;
  stayWorkingDays: number;
  /** Soft +1 when checkout day is still free for this code (ask path). */
  checkoutMorningFree?: boolean;
}): number {
  const assigned = nonNegInt(opts.assignedQty);
  const inHorizon = Math.min(assigned, nonNegInt(opts.seatsInHorizon));
  const outside = Math.max(0, assigned - inHorizon);
  const tail = nonNegInt(opts.stayWorkingDays);
  const checkout = opts.checkoutMorningFree ? 1 : 0;
  return outside + tail + checkout;
}

/** How many more seats may be added into the tail (+ optional checkout). */
export function remainingStayAdds(opts: {
  seatsInHorizon: number;
  stayWorkingDays: number;
  checkoutMorningFree?: boolean;
}): number {
  const freeTail = Math.max(0, nonNegInt(opts.stayWorkingDays) - nonNegInt(opts.seatsInHorizon));
  const checkout = opts.checkoutMorningFree ? 1 : 0;
  return freeTail + checkout;
}

/**
 * Free buckets after marks **and** unsaved package/extra draft.
 * Package goal above fact and unpaid extras share the same tail — do not
 * let extras re-use days already claimed by an unsaved package bump.
 */
export function remainingStayAddsWithDraft(opts: {
  seatsInHorizon: number;
  unsavedAdds: number;
  stayWorkingDays: number;
  checkoutMorningFree?: boolean;
}): number {
  return remainingStayAdds({
    seatsInHorizon: nonNegInt(opts.seatsInHorizon) + nonNegInt(opts.unsavedAdds),
    stayWorkingDays: opts.stayWorkingDays,
    checkoutMorningFree: opts.checkoutMorningFree,
  });
}
