/**
 * Both package quota modes are supported product modes.
 * FIXED = night-knot grid. DAILY_RATE = per-block rates.
 * Nafta may publish FIXED → DAILY_RATE; that does not retire FIXED.
 */

export type ProgramQuotaMode = "FIXED" | "DAILY_RATE";

export function resolveStoredQuotaMode(
  quotaMode: string | null | undefined,
): ProgramQuotaMode {
  return quotaMode === "DAILY_RATE" ? "DAILY_RATE" : "FIXED";
}

export type QuotaKnotRow = {
  nights: number;
  procedureCode: string;
  qty: number;
};

/**
 * Knot rows are the FIXED contract. A dynamic save never persists them,
 * even if a client still sends a knot grid.
 */
export function knotsWrittenForMode(
  quotaMode: ProgramQuotaMode,
  incoming: QuotaKnotRow[] | undefined,
  existing: QuotaKnotRow[],
): QuotaKnotRow[] {
  if (quotaMode === "DAILY_RATE") return [];
  return incoming ?? existing;
}

/**
 * Re-seed and the PDF knot import must leave a package that is already
 * DAILY_RATE untouched (no mode rollback, no new knot rows).
 */
export function seedMayRewriteFixedComposition(
  quotaMode: string | null | undefined,
): boolean {
  return quotaMode !== "DAILY_RATE";
}
