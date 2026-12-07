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

export type UnplacedPackageLine = {
  procedureCode: string;
  procedureName: string;
  qty: number;
  reason: string;
  burnPoolCode?: string | null;
};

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
}): UnplacedPackageLine[] {
  const out: UnplacedPackageLine[] = [];
  for (const line of input.lines) {
    const saved = line.orderIds.filter((id) => input.savedIds.has(id)).length;
    const missed = Math.max(0, line.qty - saved);
    if (missed < 1) continue;
    const reason = input.reasonByProcedure?.get(line.procedureCode) || input.fallbackReason;
    out.push({
      procedureCode: line.procedureCode,
      procedureName: line.procedureName,
      qty: missed,
      reason,
      ...(line.burnPoolCode ? { burnPoolCode: line.burnPoolCode } : {}),
    });
  }
  return out;
}

/** Zero seated rows → HTTP conflict. Any seated row → 200 plus an unplaced list. */
export function packageAssignFailureKind(scheduledCount: number): "conflict" | "partial" {
  return scheduledCount > 0 ? "partial" : "conflict";
}
