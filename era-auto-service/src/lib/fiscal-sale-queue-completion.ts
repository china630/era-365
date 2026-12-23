import type { SaleInput, SaleResult } from "@era/fiscal";
import { prisma } from "@/lib/prisma";

export async function applyAutoServiceFiscalSaleQueueCompletion(ctx: {
  documentRef: string;
  saleInput: SaleInput;
  result: SaleResult;
}): Promise<void> {
  const { fiscalMetadataFromOutcome } = await import("@/lib/fiscal-receipt-metadata");
  await prisma.workOrder.updateMany({
    where: { id: ctx.documentRef },
    data: {
      fiscalNumber: ctx.result.receiptId || null,
      fiscalMetadata: fiscalMetadataFromOutcome(ctx.result) ?? undefined,
    },
  });
}