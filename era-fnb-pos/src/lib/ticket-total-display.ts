/**
 * Use persisted ticket.totalAzn when present, including 0 (İkram/Zayi-only checks).
 * Do not use `Number(totalAzn) || fallback` — zero is a valid server total.
 */
export function ticketTotalAznFromTicket(
  totalAzn: string | number | null | undefined,
  computedFallback: number,
): number {
  if (totalAzn === null || totalAzn === undefined || totalAzn === "") {
    return computedFallback;
  }
  const n = Number(totalAzn);
  return Number.isFinite(n) ? n : computedFallback;
}

export function ticketNothingToPay(totalAzn: number): boolean {
  return totalAzn <= 0.009;
}