/** Map SHIFT_REQUIRED / SHIFT_STALE API codes to role-specific floor copy (spec §13.1.3). */
export function shiftGateErrorMessage(
  data: { code?: string } | null | undefined,
  mayCloseShift: boolean,
  t: (key: "shiftRequired" | "shiftStaleWaiter" | "shiftStaleCashier") => string,
): string | null {
  if (!data?.code) return null;
  if (data.code === "SHIFT_REQUIRED") return t("shiftRequired");
  if (data.code === "SHIFT_STALE") {
    return mayCloseShift ? t("shiftStaleCashier") : t("shiftStaleWaiter");
  }
  return null;
}