import { prisma } from "@/lib/prisma";
import { decimalToNumber } from "@/lib/decimal";

/** Sum of prepay fiscal deposits applied (or still held) on this stay — Omnitech prepaymentSum. */
export async function reservationPrepaymentSumForSale(reservationId: string): Promise<number> {
  const rows = await prisma.folioDeposit.findMany({
    where: {
      reservationId,
      fiscalReceiptKind: "PREPAY",
      status: { in: ["HELD", "APPLIED"] },
    },
    select: { amount: true },
  });
  const total = rows.reduce((sum, row) => sum + decimalToNumber(row.amount), 0);
  return Math.round(total * 100) / 100;
}