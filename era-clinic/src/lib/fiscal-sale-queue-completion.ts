import type { SaleInput, SaleResult } from "@era/fiscal";
import { prisma } from "@/lib/prisma";

export async function applyClinicFiscalSaleQueueCompletion(ctx: {
  documentRef: string;
  saleInput: SaleInput;
  result: SaleResult;
}): Promise<void> {
  const { fiscalMetadataFromOutcome } = await import("@/lib/fiscal-receipt-metadata");
  const patch = {
    fiscalReceiptId: ctx.result.receiptId || null,
    fiscalQrPayload: ctx.result.qrPayload ?? null,
    fiscalMetadata: fiscalMetadataFromOutcome(ctx.result) ?? undefined,
  };
  await prisma.clinicReceipt.updateMany({
    where: { id: ctx.documentRef },
    data: patch,
  });
  await prisma.clinicReceiptPayment.updateMany({
    where: { receiptId: ctx.documentRef },
    data: { fiscalReceiptId: patch.fiscalReceiptId },
  });
}