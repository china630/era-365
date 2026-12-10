/**
 * Whether a resource-matrix bar should be cleared for a calendar slot.
 *
 * Hotel stay close sets episode CLOSED first, then marks past/today FIXED
 * SCHEDULED → NO_SHOW (booking kept). CLOSED alone must not wipe NO_SHOW /
 * COMPLETED / CHECKED_IN / NO_SHOW / CLOSED_UNPAID evidence from `/sanatorium/resources`.
 * CLOSED_UNPAID is a past unpaid extra. The bar stays so history is not rewritten.
 */
export function resourceMatrixSlotGone(input: {
  orderStatus?: string | null;
  episodeStatus?: string | null;
}): boolean {
  const status = input.orderStatus?.trim() || "";
  if (!status) return true;
  if (
    status === "CANCELLED" ||
    status === "UNPAID_MISSED" ||
    status === "PROPOSED"
  ) {
    return true;
  }
  // CLOSED episode is normal after checkout — keep seated evidence statuses.
  void input.episodeStatus;
  return false;
}
