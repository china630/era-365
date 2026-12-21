/** Pure view helpers for the v3 assign window. No planner changes. */

export function dayColumnTone(input: {
  ymd: string;
  todayYmd: string;
  checkoutYmd: string | null;
  closed: boolean;
  sunday: boolean;
}): "closed" | "past" | "open" {
  if (
    input.closed ||
    input.sunday ||
    (input.checkoutYmd != null && input.ymd === input.checkoutYmd)
  ) {
    return "closed";
  }
  if (input.todayYmd && input.ymd < input.todayYmd) return "past";
  return "open";
}

export function extraDepartmentGroups<
  T extends { code: string; name: string; departmentName: string },
>(rows: T[], otherLabel: string): Array<{ department: string; rows: T[] }> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const key = row.departmentName.trim() || otherLabel;
    const list = groups.get(key) ?? [];
    list.push(row);
    groups.set(key, list);
  }
  return [...groups.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([department, items]) => ({
      department,
      rows: items.slice().sort((a, b) => a.name.localeCompare(b.name) || a.code.localeCompare(b.code)),
    }));
}

export type AssignCardState = "package" | "paid" | "mixed";

/** One stepper card: package (blue), paid-only (red), or both (gray total). */
export function assignCardState(input: { packageSeats: number; extraSeats: number }): AssignCardState | null {
  if (input.packageSeats > 0 && input.extraSeats > 0) return "mixed";
  if (input.packageSeats === 0 && input.extraSeats > 0) return "paid";
  if (input.packageSeats > 0) return "package";
  return null;
}

/** Paid / over-limit card: same fields as a package card, red accent. */
export function paidOnlyCard(input: { packageSeats: number; extraSeats: number }): boolean {
  return assignCardState(input) === "paid";
}

/** Plus adds a paid seat when the package quota for this code is already full. */
export function assignPlusKind(input: { state: AssignCardState; packageRoom: number }): "package" | "paid" {
  if (input.state === "paid" || input.packageRoom <= 0) return "paid";
  return "package";
}

/** Hover delay before the seat-dot popover. Stays inside 350–400ms. */
export const SEAT_DOT_HOVER_MS = 380;

export type SeatFact = "done" | "started" | "missed" | "planned";

/** Past or already started seats open a read-only card. A future unstarted seat stays editable. */
export function seatFact(input: { ymd: string; todayYmd: string; started: boolean }): SeatFact {
  if (input.started && input.todayYmd && input.ymd < input.todayYmd) return "done";
  if (input.started) return "started";
  if (input.todayYmd && input.ymd < input.todayYmd) return "missed";
  return "planned";
}

export function seatDetailReadOnly(fact: SeatFact): boolean {
  return fact !== "planned";
}

/** Move-slot is super-admin, chief doctor / clinic admin override, or the FO manager. A plain doctor does not get it. */
export function canMoveSeatSlot(input: {
  isPlatformSuperAdmin: boolean;
  canOverride: boolean;
  isFoManager: boolean;
}): boolean {
  return input.isPlatformSuperAdmin || input.canOverride || input.isFoManager;
}

/** Unit × count = total. Null when the price is unknown or the count is zero. */
export function extraPriceLine(input: { unitPrice: number | null; count: number }): string | null {
  if (input.count <= 0) return null;
  const unit = input.unitPrice;
  if (unit == null || !Number.isFinite(unit)) return null;
  const total = Math.round(unit * input.count * 100) / 100;
  return `${unit.toFixed(2)} × ${input.count} = ${total.toFixed(2)} AZN`;
}

/** Minus peels an unpaid extra first, then a package seat. */
export function assignMinusKind(input: {
  state: AssignCardState;
  canMinusPaid: boolean;
  canMinusPackage: boolean;
}): "paid" | "package" | null {
  if (input.state === "paid") return input.canMinusPaid ? "paid" : null;
  if (input.state === "mixed") {
    if (input.canMinusPaid) return "paid";
    return input.canMinusPackage ? "package" : null;
  }
  return input.canMinusPackage ? "package" : null;
}

export function unpaidAmountDue(
  seats: Array<{ procedureCode: string; inPackage: boolean; paid: boolean }>,
  priceOf: (code: string) => number | null,
): number {
  let sum = 0;
  for (const seat of seats) {
    if (seat.inPackage || seat.paid) continue;
    const price = priceOf(seat.procedureCode);
    if (price == null || !Number.isFinite(price)) continue;
    sum += price;
  }
  return Math.round(sum * 100) / 100;
}
