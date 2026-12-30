import type { ManagerOperationType } from "@/lib/manager-operation-types";

export type ManagerRequestRowLike = {
  id: string;
  ticketId: string;
  operationType: string;
  status: string;
  paramsJson?: unknown;
};

export function lineIdsFromManagerParams(
  params: unknown,
  operationType: string,
): string[] {
  if (!params || typeof params !== "object" || Array.isArray(params)) return [];
  const raw = params as Record<string, unknown>;
  if (typeof raw.lineId === "string") return [raw.lineId];
  if (Array.isArray(raw.lineIds)) {
    return raw.lineIds.map(String).filter(Boolean);
  }
  return [];
}

export function findPendingRequestMatch(
  rows: ManagerRequestRowLike[],
  input: { ticketId: string; operationType: ManagerOperationType; params: Record<string, unknown> },
): ManagerRequestRowLike | undefined {
  return rows.find((row) => {
    if (row.status !== "PENDING" || row.ticketId !== input.ticketId) return false;
    if (row.operationType !== input.operationType) return false;
    const a = row.paramsJson;
    if (!a || typeof a !== "object" || Array.isArray(a)) return false;
    const left = a as Record<string, unknown>;
    for (const key of Object.keys(input.params)) {
      const lv = left[key];
      const rv = input.params[key];
      if (Array.isArray(lv) && Array.isArray(rv)) {
        if (lv.length !== rv.length || lv.some((v, i) => String(v) !== String(rv[i]))) return false;
        continue;
      }
      if (String(lv ?? "") !== String(rv ?? "")) return false;
    }
    return true;
  });
}

export function pendingLineIdsForTicket(
  rows: ManagerRequestRowLike[],
  ticketId: string,
): Set<string> {
  const out = new Set<string>();
  for (const row of rows) {
    if (row.status !== "PENDING" || row.ticketId !== ticketId) continue;
    const whole = ["VOID_CHECK", "MOVE_TABLE", "MERGE_TABLES", "DISCOUNT"].includes(row.operationType);
    if (whole) continue;
    for (const id of lineIdsFromManagerParams(row.paramsJson, row.operationType)) {
      out.add(id);
    }
  }
  return out;
}

export function ticketIdsWithPendingWholeCheck(rows: ManagerRequestRowLike[]): Set<string> {
  const out = new Set<string>();
  for (const row of rows) {
    if (row.status !== "PENDING") continue;
    out.add(row.ticketId);
  }
  return out;
}