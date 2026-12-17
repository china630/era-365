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

/** Paid / over-limit card: same fields as a package card, red accent. */
export function paidOnlyCard(input: { packageSeats: number; extraSeats: number }): boolean {
  return input.packageSeats === 0 && input.extraSeats > 0;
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
