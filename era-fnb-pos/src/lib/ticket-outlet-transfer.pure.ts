import { isBillableTicketLine } from "@/lib/ticket-line-billing";

export type OutletTransferMode = "FULL_TABLE" | "MERGE" | "LINES";

export function outletsAllowCrossTransfer(
  source: { active: boolean; propertyCode: string | null },
  target: { active: boolean; propertyCode: string | null },
): boolean {
  if (!source.active || !target.active) return false;
  const a = source.propertyCode?.trim() || null;
  const b = target.propertyCode?.trim() || null;
  if (a && b && a.toLowerCase() !== b.toLowerCase()) return false;
  return true;
}

export function computeServiceAzn(subtotalAzn: number, serviceChargePct: number): number {
  const pct = Math.min(100, Math.max(0, Number(serviceChargePct) || 0));
  return Math.round(subtotalAzn * (pct / 100) * 100) / 100;
}

export function sumBillableSubtotal(
  lines: Array<{
    qty: number;
    unitPriceAzn: { toString(): string } | number;
    kitchenStatus: string;
    lineOp?: string | null;
  }>,
): number {
  return lines.reduce((sum, line) => {
    if (!isBillableTicketLine(line as Parameters<typeof isBillableTicketLine>[0])) return sum;
    return sum + line.qty * Number(line.unitPriceAzn);
  }, 0);
}

export function remapSeatNumbers(
  movingSeats: Array<number | null | undefined>,
  occupiedOnTarget: Set<number>,
): Map<number, number> {
  const map = new Map<number, number>();
  let next = 1;
  const taken = new Set(occupiedOnTarget);
  for (const seat of movingSeats) {
    if (seat == null || seat < 1) continue;
    if (map.has(seat)) continue;
    if (!taken.has(seat)) {
      map.set(seat, seat);
      taken.add(seat);
      continue;
    }
    while (taken.has(next)) next += 1;
    map.set(seat, next);
    taken.add(next);
    next += 1;
  }
  return map;
}