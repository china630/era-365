import { prisma } from "@/lib/prisma";
import { decimalToNumber } from "@/lib/decimal";
import { parseStoredFiscalMetadata } from "@/lib/fiscal-receipt-metadata";

export type ReservationPrepayForFiscalSale = {
  prepaymentSum: number;
  prepaymentParents: string[];
  depositIds: string[];
};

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
    select: { id: true, amount: true, fiscalMetadata: true },
    orderBy: { heldAt: "asc" },
  });
  const prepaymentParents: string[] = [];
  const depositIds: string[] = [];
  let prepaymentSum = 0;
  for (const row of rows) {
    const meta = parseStoredFiscalMetadata(row.fiscalMetadata);
    const longId = meta?.longId?.trim();
    if (!longId) continue;
    prepaymentParents.push(longId);
    depositIds.push(row.id);
    prepaymentSum += decimalToNumber(row.amount);
  }
  prepaymentSum = Math.round(prepaymentSum * 100) / 100;
  return { prepaymentSum, prepaymentParents, depositIds };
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