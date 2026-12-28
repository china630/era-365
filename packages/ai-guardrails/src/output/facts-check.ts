import type { FactSnapshot } from "../types";

export function priceOutOfTolerance(
  draft: string,
  facts: FactSnapshot | undefined,
  tolerancePct: number,
): string | null {
  if (!facts?.prices?.length) return null;
  const amounts = [...draft.matchAll(/\b(\d+(?:[.,]\d{1,2})?)\s*(?:AZN|USD|EUR|₼)\b/gi)];
  for (const m of amounts) {
    const quoted = Number.parseFloat(m[1].replace(",", "."));
    if (!Number.isFinite(quoted)) continue;
    const match = facts.prices.find((p) => Math.abs(p.amount - quoted) <= p.amount * (tolerancePct / 100));
    if (!match) return "PRICE_NOT_IN_FACTS";
  }
  const discountInText = [...draft.matchAll(/\b(\d{1,2})\s*%/g)].map((x) => Number(x[1]));
  if (facts.discountPct != null && discountInText.some((d) => d > facts.discountPct!)) {
    return "DISCOUNT_NOT_IN_FACTS";
  }
  return null;
}