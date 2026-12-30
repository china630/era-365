/** Backoff for staff-restore polling while `staffRestorePending` (ms). */
export function nextRestorePollMs(attempt: number): number {
  const n = Math.max(0, attempt);
  return Math.min(15_000, 2_000 + n * 1_500);
}

export const RESTORE_ACTIONS_DELAY_MS = 8_000;