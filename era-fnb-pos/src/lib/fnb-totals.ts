/** Ticket totals shared with the desktop fixtures. Matches recalculateTicketTotals. */

export type TotalsLine = {
  qty: number;
  unitPriceAzn: number;
  kitchenStatus: string;
  lineOp?: string | null;
};

export function isBillableTotalsLine(line: TotalsLine): boolean {
  if (line.kitchenStatus === "VOID") return false;
  return (line.lineOp ?? "NONE") === "NONE";
}

export function applyDiscount(subtotal: number, discountPercent: number): number {
  const pct = Math.min(100, Math.max(0, discountPercent));
  return Math.round(subtotal * (1 - pct / 100) * 100) / 100;
}

export function computeTicketTotals(lines: TotalsLine[], discountPercent: number): { subtotalAzn: number; totalAzn: number } {
  const subtotal = lines.reduce((sum, line) => {
    if (!isBillableTotalsLine(line)) return sum;
    return sum + line.qty * Number(line.unitPriceAzn);
  }, 0);
  const rounded = Math.round(subtotal * 100) / 100;
  return { subtotalAzn: rounded, totalAzn: applyDiscount(rounded, discountPercent) };
}
