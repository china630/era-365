export type TotalsLine = {
  qty: number;
  unitPriceAzn: number;
  kitchenStatus: string;
  lineOp?: string | null;
};

export function computeTicketTotals(lines: TotalsLine[], discountPercent: number): { subtotalAzn: number; totalAzn: number } {
  const subtotal = lines.reduce((sum, line) => {
    if (line.kitchenStatus === "VOID") return sum;
    if ((line.lineOp ?? "NONE") !== "NONE") return sum;
    return sum + line.qty * Number(line.unitPriceAzn);
  }, 0);
  const pct = Math.min(100, Math.max(0, discountPercent));
  const rounded = Math.round(subtotal * 100) / 100;
  return { subtotalAzn: rounded, totalAzn: Math.round(rounded * (1 - pct / 100) * 100) / 100 };
}
