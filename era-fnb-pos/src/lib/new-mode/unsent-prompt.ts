/** Confirm when leaving or paying with unsent kitchen lines (spec 10.9.3, 10.10.1, 14.13). */
export function confirmProceedWithUnsent(
  unsentCount: number,
  message: string,
): boolean {
  if (unsentCount <= 0) return true;
  return window.confirm(message);
}