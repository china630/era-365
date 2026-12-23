import type { SaleInput, SaleResult } from "@era/fiscal";
import { prisma } from "@/lib/prisma";

async function fiscalPatchFromResult(result: SaleResult) {
  const { fiscalMetadataFromOutcome } = await import("@/lib/fiscal-receipt-metadata");
  return {
    fiscalReceiptId: result.receiptId || null,
    fiscalQrPayload: result.qrPayload ?? null,
    fiscalMetadata: fiscalMetadataFromOutcome(result) ?? undefined,
  };
}

function paymentIdFromDocumentRef(documentRef: string, saleInput: SaleInput): string | null {
  const meta = saleInput.metadata as { paymentId?: string } | undefined;
  if (meta?.paymentId?.trim()) return meta.paymentId.trim();
  if (!documentRef.startsWith("pay:")) return null;
  const rest = documentRef.slice(4);
  const colon = rest.indexOf(":");
  return colon === -1 ? rest : rest.slice(0, colon);
}

function depositIdFromDocumentRef(documentRef: string): string | null {
  if (documentRef.startsWith("deposit-payout:")) {
    return documentRef.slice("deposit-payout:".length);
  }
  if (documentRef.startsWith("deposit:")) {
    return documentRef.slice("deposit:".length).split(":")[0] ?? null;
  }
  return null;
}

/** Back-fill fiscal ids on payments/deposits/hub rows after queue drain. */
export async function applyHotelFiscalSaleQueueCompletion(ctx: {
  documentRef: string;
  saleInput: SaleInput;
  result: SaleResult;
}): Promise<void> {
  const patch = await fiscalPatchFromResult(ctx.result);
  const { completeDeferredSettlePrepayOffset } = await import(
    "@/lib/services/folio-settle-prepay-offset"
  );
  if (await completeDeferredSettlePrepayOffset(ctx)) return;
  if (ctx.documentRef.startsWith("settle:")) {
    const settlementId = ctx.documentRef.slice("settle:".length);
    await prisma.folioPayment.updateMany({
      where: { settlementId },
      data: patch,
    });
    const meta = ctx.saleInput.metadata as { prepayDepositIds?: string } | undefined;
    const ids =
      meta?.prepayDepositIds
        ?.split(",")
        .map((id) => id.trim())
        .filter(Boolean) ?? [];
    if (ids.length) {
      const { markFolioDepositsPrepayFiscallyApplied } = await import(
        "@/lib/services/folio-prepay-sum"
      );
      await markFolioDepositsPrepayFiscallyApplied(ids);
    }
    return;
  }
  const paymentId = paymentIdFromDocumentRef(ctx.documentRef, ctx.saleInput);
  if (paymentId) {
    await prisma.folioPayment.updateMany({
      where: { id: paymentId },
      data: patch,
    });
    const meta = ctx.saleInput.metadata as { prepayDepositIds?: string } | undefined;
    const ids =
      meta?.prepayDepositIds
        ?.split(",")
        .map((id) => id.trim())
        .filter(Boolean) ?? [];
    if (ids.length) {
      const { markFolioDepositsPrepayFiscallyApplied } = await import(
        "@/lib/services/folio-prepay-sum"
      );
      await markFolioDepositsPrepayFiscallyApplied(ids);
    }
    return;
  }
  const depositId = depositIdFromDocumentRef(ctx.documentRef);
  if (depositId) {
    const deposit = await prisma.folioDeposit.update({
      where: { id: depositId },
      data: {
        fiscalReceiptId: patch.fiscalReceiptId,
        fiscalMetadata: patch.fiscalMetadata,
      },
      select: { reservationId: true, fiscalReceiptKind: true },
    });
    if (deposit.fiscalReceiptKind === "PREPAY") {
      const { tryCompletePendingSettlePrepayOffsets } = await import(
        "@/lib/services/folio-settle-prepay-offset"
      );
      await tryCompletePendingSettlePrepayOffsets(deposit.reservationId);
    }
    return;
  }
  const pending = await prisma.settlementPendingCharge.findUnique({
    where: { id: ctx.documentRef },
    select: { id: true },
  });
  if (pending) {
    await prisma.settlementPendingCharge.update({
      where: { id: pending.id },
      data: {
        fiscalReceiptId: patch.fiscalReceiptId,
        fiscalReceiptNo: patch.fiscalReceiptId,
        fiscalQrPayload: patch.fiscalQrPayload,
        fiscalMetadata: patch.fiscalMetadata,
        fiscalStatus: "DONE",
      },
    });
  }
}