import {
  isFiscalPaymentMethod,
  isFiscalSkipped,
  refundForSatelliteRouted,
} from "@era/satellite-kit";
import type { Prisma } from "@prisma/client";
import {
  fiscalMetadataFromOutcome,
  parseStoredFiscalMetadata,
} from "@/lib/fiscal-receipt-metadata";

export type RetailReturnFiscalResult = {
  fiscalNumber: string | null;
  fiscalMetadata?: Prisma.InputJsonValue;
};

/** Issue a kit refund for a paid own-fiscal receipt. Hub/folio returns stay on hotel. */
export async function refundPaidRetailReceiptFiscal(input: {
  organizationId: string;
  original: {
    id: string;
    amountNet: { toString(): string } | number;
    paymentMethod: string | null;
    fiscalNumber: string | null;
    fiscalMetadata: unknown;
    reservationId: string | null;
    roomNumber: string | null;
    registerId: string;
    outlet: { code: string };
    shift: { fiscalDeviceId: string | null; bankTerminalId: string | null };
    lines: Array<{
      lineStatus: string;
      plu: string | null;
      barcode: string | null;
      description: string;
      qty: number;
      unitPrice: { toString(): string } | number;
    }>;
  };
}): Promise<RetailReturnFiscalResult> {
  const original = input.original;
  const method = original.paymentMethod ?? "";
  if (
    !original.fiscalNumber ||
    original.reservationId ||
    original.roomNumber ||
    !isFiscalPaymentMethod(method)
  ) {
    return { fiscalNumber: null };
  }

  const amount = Number(original.amountNet);
  const refunded = await refundForSatelliteRouted({
    organizationId: input.organizationId,
    documentRef: `return:${original.id}`,
    originalReceiptId: original.fiscalNumber,
    amount,
    outletCode: original.outlet.code,
    registerRef: original.registerId,
    fiscalDeviceId: original.shift.fiscalDeviceId ?? undefined,
    shiftFiscalDeviceId: original.shift.fiscalDeviceId ?? undefined,
    bankTerminalId: original.shift.bankTerminalId ?? undefined,
    fiscalMetadata: parseStoredFiscalMetadata(original.fiscalMetadata),
    lines: original.lines
      .filter((line) => line.lineStatus === "ACTIVE")
      .map((line) => ({
        sku: line.plu ?? line.barcode ?? undefined,
        name: line.description || "Item",
        qty: Number(line.qty),
        unitPrice: Number(line.unitPrice),
      })),
    tenders: [{ method, amount }],
  });

  if (isFiscalSkipped(refunded)) {
    return { fiscalNumber: null };
  }
  return {
    fiscalNumber: refunded.receiptId,
    fiscalMetadata: fiscalMetadataFromOutcome(refunded),
  };
}
