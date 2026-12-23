import type { MixedTenderReceiptMode } from "./fiscal-settings";
import type { SaleInput, Tender } from "./types";

const CASH_LIKE = new Set(["CASH", "CARD"]);

/** Split a multi-tender sale into per-tender sales when mode is PER_TENDER. */
export function expandSalesForMixedTenderMode(
  input: SaleInput,
  mode: MixedTenderReceiptMode,
): SaleInput[] {
  const fiscalTenders = input.tenders.filter((t) =>
    CASH_LIKE.has(t.method.trim().toUpperCase()),
  );
  if (mode !== "PER_TENDER" || fiscalTenders.length <= 1) {
    return [input];
  }
  const label = input.lines[0]?.name ?? "Payment";
  return fiscalTenders.map((tender, index) => {
    const suffix = tender.method.trim().toUpperCase() === "CASH" ? "cash" : "card";
    return {
      ...input,
      documentRef: `${input.documentRef}:${suffix}:${index}`,
      lines: [{ name: label, qty: 1, unitPrice: tender.amount }],
      tenders: [tender],
      prepaymentSum: undefined,
    };
  });
}

export function isCashLikeTender(method: string): boolean {
  return CASH_LIKE.has(method.trim().toUpperCase());
}

export function sumCashLikeTenders(tenders: Tender[]): number {
  return tenders
    .filter((t) => isCashLikeTender(t.method))
    .reduce((s, t) => s + t.amount, 0);
}