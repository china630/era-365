import type { FactSnapshot } from "../types";

/** True only when non-empty supporting facts exist (not merely `{}` or empty arrays). */
export function hasSupportingFacts(facts?: FactSnapshot): boolean {
  if (!facts) return false;
  if (facts.discountPct != null && Number.isFinite(facts.discountPct)) return true;
  if (facts.leadEstimatedAmount != null && Number.isFinite(facts.leadEstimatedAmount)) {
    return true;
  }
  if (facts.prices?.some((p) => Number.isFinite(p.amount))) return true;
  return false;
}