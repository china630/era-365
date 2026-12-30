import type { Snapshot } from "../bindings/types";

/** Device approved with a staff token but identity not validated yet (restart bootstrap). */
export function staffRestorePending(snap: Snapshot): boolean {
  return Boolean(snap.staffRestorePending);
}

export function staffSessionReady(snap: Snapshot): boolean {
  return snap.phase === "ready" && !staffRestorePending(snap);
}

export function isKitchenUser(snap: Snapshot): boolean {
  return snap.staffRole === "FB_KITCHEN" || snap.profile === "KDS";
}

/** Cashier ops must stay hidden until kitchen/cashier role is known after restore. */
export function blocksCashierChrome(snap: Snapshot): boolean {
  if (snap.phase !== "ready") return false;
  if (staffRestorePending(snap)) return true;
  return isKitchenUser(snap);
}