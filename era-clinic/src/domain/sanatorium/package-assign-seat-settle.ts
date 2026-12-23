/**
 * After a seating error, SCHEDULED rows from this save stay.
 * A 409 is only for a save that persisted nothing.
 */

export type PackageSeatLine = {
  procedureCode: string;
  procedureName: string;
  qty: number;
  orderIds: string[];
  burnPoolCode?: string | null;
};

export type UnplacedDayVerdict = {
  ymd: string;
  reason: string;
  block?: string;
  limit?: number;
  used?: number;
  codes?: string[];
  cabinFree?: string[];
  staffFree?: string[];
};

export type UnplacedPackageLine = {
  procedureCode: string;
  procedureName: string;
  qty: number;
  /** Legacy rollup. The doctor-facing list is `days`. */
  reason: string;
  days?: UnplacedDayVerdict[];
  burnPoolCode?: string | null;
};

/** Keep `days` when the row has them. Callers without a day list pass through unchanged. */
export function copyMissDays(row: object): { days?: UnplacedDayVerdict[] } {
  const days = (row as { days?: UnplacedDayVerdict[] | null }).days;
  return days && days.length > 0 ? { days } : {};
}

export function collectMissDaysByProcedure(
  misses: Array<{
    procedureCode?: string;
    ymd?: string;
    reason?: string;
    days?: UnplacedDayVerdict[];
  }>,
): Map<string, UnplacedDayVerdict[]> {
  const out = new Map<string, UnplacedDayVerdict[]>();
  for (const miss of misses) {
    const code = miss.procedureCode;
    if (!code) continue;
    const incoming =
      miss.days && miss.days.length > 0
        ? miss.days
        : miss.ymd
          ? [{ ymd: miss.ymd, reason: miss.reason || "" }]
          : [];
    if (incoming.length === 0) continue;
    const list = out.get(code) ?? [];
    for (const day of incoming) {
      if (!day.ymd || !day.reason) continue;
      if (list.some((row) => row.ymd === day.ymd && row.reason === day.reason)) continue;
      list.push({
        ymd: day.ymd,
        reason: day.reason,
        ...(day.block ? { block: day.block } : {}),
        ...(day.limit != null ? { limit: day.limit } : {}),
        ...(day.used != null ? { used: day.used } : {}),
        ...(day.codes && day.codes.length > 0 ? { codes: day.codes } : {}),
        ...(day.cabinFree && day.cabinFree.length > 0 ? { cabinFree: day.cabinFree } : {}),
        ...(day.staffFree && day.staffFree.length > 0 ? { staffFree: day.staffFree } : {}),
      });
    }
    list.sort((a, b) => a.ymd.localeCompare(b.ymd));
    out.set(code, list);
  }
  return out;
}

export function seatLinesFromCreated(
  lines: Array<{ procedureCode: string; qty: number; quotaCode: string }>,
  createdIds: string[],
  nameByCode: ReadonlyMap<string, string>,
): PackageSeatLine[] {
  const out: PackageSeatLine[] = [];
  let offset = 0;
  for (const line of lines) {
    const qty = Math.max(0, Math.floor(Number(line.qty) || 0));
    const orderIds = createdIds.slice(offset, offset + qty);
    offset += qty;
    out.push({
      procedureCode: line.procedureCode,
      procedureName: nameByCode.get(line.procedureCode) || line.procedureCode,
      qty,
      orderIds,
      burnPoolCode: line.quotaCode !== line.procedureCode ? line.quotaCode : null,
    });
  }
  return out;
}

export function unplacedPackageLines(input: {
  lines: PackageSeatLine[];
  /** SCHEDULED ids plus noon-hold ids that must not be re-posted. */
  savedIds: ReadonlySet<string>;
  fallbackReason: string;
  reasonByProcedure?: ReadonlyMap<string, string>;
  daysByProcedure?: ReadonlyMap<string, UnplacedDayVerdict[]>;
}): UnplacedPackageLine[] {
  const out: UnplacedPackageLine[] = [];
  for (const line of input.lines) {
    const saved = line.orderIds.filter((id) => input.savedIds.has(id)).length;
    const missed = Math.max(0, line.qty - saved);
    if (missed < 1) continue;
    const reason = input.reasonByProcedure?.get(line.procedureCode) || input.fallbackReason;
    const days = input.daysByProcedure?.get(line.procedureCode);
    out.push({
      procedureCode: line.procedureCode,
      procedureName: line.procedureName,
      qty: missed,
      reason,
      ...(days && days.length > 0 ? { days } : {}),
      ...(line.burnPoolCode ? { burnPoolCode: line.burnPoolCode } : {}),
    });
  }
  return out;
}

/** Zero seated rows → HTTP conflict. Any seated row → 200 plus an unplaced list. */
export function packageAssignFailureKind(scheduledCount: number): "conflict" | "partial" {
  return scheduledCount > 0 ? "partial" : "conflict";
}
