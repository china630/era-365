import { prisma } from "@/lib/prisma";
import { decimalToNumber } from "@/lib/decimal";
import { parseStoredFiscalMetadata } from "@/lib/fiscal-receipt-metadata";

export type ReservationPrepayForFiscalSale = {
  /** Sum of deposits with long_id ready for parents[]. */
  prepaymentSum: number;
  prepaymentParents: string[];
  depositIds: string[];
  /** PREPAY deposits fiscalized but long_id not on row yet (queue in flight). */
  pendingDepositIds: string[];
  pendingAmount: number;
};

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Prepay deposits not yet offset on a settlement sale (OmniCashier 6.20 parents). */
export async function reservationPrepayForFiscalSale(
  reservationId: string,
): Promise<ReservationPrepayForFiscalSale> {
  const rows = await prisma.folioDeposit.findMany({
    where: {
      reservationId,
      fiscalReceiptKind: "PREPAY",
      fiscalPrepayAppliedAt: null,
      status: { in: ["HELD", "APPLIED"] },
    },
    select: { id: true, amount: true, fiscalMetadata: true, fiscalReceiptId: true },
    orderBy: { heldAt: "asc" },
  });
  const prepaymentParents: string[] = [];
  const depositIds: string[] = [];
  const pendingDepositIds: string[] = [];
  let prepaymentSum = 0;
  let pendingAmount = 0;
  for (const row of rows) {
    const amount = decimalToNumber(row.amount);
    const meta = parseStoredFiscalMetadata(row.fiscalMetadata);
    const longId = meta?.longId?.trim();
    if (longId) {
      prepaymentParents.push(longId);
      depositIds.push(row.id);
      prepaymentSum += amount;
      continue;
    }
    pendingDepositIds.push(row.id);
    pendingAmount += amount;
  }
  return {
    prepaymentSum: roundMoney(prepaymentSum),
    prepaymentParents,
    depositIds,
    pendingDepositIds,
    pendingAmount: roundMoney(pendingAmount),
  };
}

/** Portion of held prepay that may offset this folio balance (never above balance). */
export function applicablePrepayOffsetAmount(
  prepay: ReservationPrepayForFiscalSale,
  folioBalance: number,
): number {
  const totalEligible = roundMoney(prepay.prepaymentSum + prepay.pendingAmount);
  return roundMoney(Math.min(totalEligible, Math.max(0, folioBalance)));
}

/** Ready parents/sum for an immediate fiscal sale (excludes deposits still queuing). */
export function readyPrepayForFiscalSale(
  prepay: ReservationPrepayForFiscalSale,
  folioBalance: number,
): {
  prepaymentSum: number;
  prepaymentParents: string[];
  depositIds: string[];
} {
  const cap = applicablePrepayOffsetAmount(prepay, folioBalance);
  if (cap <= 0 || prepay.prepaymentSum <= 0) {
    return { prepaymentSum: 0, prepaymentParents: [], depositIds: [] };
  }
  const prepaymentSum = roundMoney(Math.min(prepay.prepaymentSum, cap));
  return {
    prepaymentSum,
    prepaymentParents: prepay.prepaymentParents,
    depositIds: prepay.depositIds,
  };
}

/** @deprecated Prefer reservationPrepayForFiscalSale — sum only. */
export async function reservationPrepaymentSumForSale(reservationId: string): Promise<number> {
  const row = await reservationPrepayForFiscalSale(reservationId);
  return row.prepaymentSum;
}

export async function markFolioDepositsPrepayFiscallyApplied(
  depositIds: string[],
): Promise<void> {
  if (!depositIds.length) return;
  await prisma.folioDeposit.updateMany({
    where: { id: { in: depositIds }, fiscalPrepayAppliedAt: null },
    data: { fiscalPrepayAppliedAt: new Date() },
  });
}