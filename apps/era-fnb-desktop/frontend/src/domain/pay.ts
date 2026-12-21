export type PayLine = { method: string; amount: number; cashTendered?: number };

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function changeFromCash(lines: PayLine[]): number {
  let change = 0;
  for (const line of lines) {
    if (line.method.toUpperCase() === "CASH" && (line.cashTendered ?? 0) > 0) {
      change += (line.cashTendered ?? 0) - line.amount;
    }
  }
  return change < 0 ? 0 : round2(change);
}

export function comboKey(lines: PayLine[]): string {
  const keys = [...new Set(lines.map((line) => line.method.toUpperCase()).filter(Boolean))];
  keys.sort((a, b) => {
    const rank = (method: string) => (method === "CASH" ? 0 : method === "CARD" ? 1 : 2);
    return rank(a) - rank(b) || a.localeCompare(b);
  });
  return keys.join("+");
}

export function allowCombo(allowed: string, lines: PayLine[]): boolean {
  const value = allowed.trim();
  if (!value || value.toUpperCase() === "ALL") return true;
  const key = comboKey(lines);
  return value.split(",").some((part) => part.trim().toUpperCase() === key);
}

export function paidTotal(lines: PayLine[]): number {
  return round2(lines.reduce((sum, line) => sum + line.amount, 0));
}
