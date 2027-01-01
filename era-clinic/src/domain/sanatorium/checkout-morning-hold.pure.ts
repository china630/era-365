/**
 * Shared checkout-morning hold classification (server seat + package-assign modal).
 * Placement on the pre-checkout horizon may defer to the ask-only checkout-morning bucket.
 */
export type CheckoutMorningHoldMiss = {
  reason?: string | null;
  hitAttemptCap?: boolean;
  /** OPEN extras/package rows never hold for checkout morning. */
  schedulingMode?: "OPEN" | "FIXED" | string;
};

export function isCheckoutMorningHoldMiss(miss: CheckoutMorningHoldMiss): boolean {
  if (miss.hitAttemptCap === true) return false;
  if (miss.schedulingMode === "OPEN") return false;
  const reason = typeof miss.reason === "string" ? miss.reason.trim() : "";
  if (!reason) return false;
  return true;
}