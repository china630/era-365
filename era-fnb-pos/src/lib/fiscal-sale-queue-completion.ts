import type { SaleInput, SaleResult } from "@era/fiscal";
import { prisma } from "@/lib/prisma";
import { TicketFiscalStatus } from "@prisma/client";

export async function applyFnbFiscalSaleQueueCompletion(ctx: {
  documentRef: string;
  saleInput: SaleInput;
  result: SaleResult;
}): Promise<void> {
  const { fiscalMetadataFromOutcome } = await import("@/lib/fiscal-receipt-metadata");
  await prisma.ticket.updateMany({
    where: { id: ctx.documentRef },
    data: {
      fiscalStatus: TicketFiscalStatus.DONE,
      fiscalReceiptId: ctx.result.receiptId || null,
      fiscalReceiptNo: ctx.result.receiptId || null,
      fiscalQr: ctx.result.qrPayload ?? null,
      fiscalMetadata: fiscalMetadataFromOutcome(ctx.result) ?? undefined,
    },
  });
}