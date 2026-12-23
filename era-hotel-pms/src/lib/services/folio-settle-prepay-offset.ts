import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";
import { decimalToNumber } from "@/lib/decimal";
import {
  markFolioDepositsPrepayFiscallyApplied,
  readyPrepayForFiscalSale,
  reservationPrepayForFiscalSale,
} from "@/lib/services/folio-prepay-sum";

/** After a prepay deposit gets long_id, issue deferred settlement offset sales. */
export async function tryCompletePendingSettlePrepayOffsets(
  reservationId: string,
): Promise<void> {
  const pending = await prisma.folioSettlement.findMany({
    where: {
      reservationId,
      prepayOffsetFiscalPending: true,
      status: "COMPLETED",
    },
    orderBy: { completedAt: "asc" },
  });
  if (!pending.length) return;

  const prepayAll = await reservationPrepayForFiscalSale(reservationId);
  if (prepayAll.pendingDepositIds.length > 0) return;

  const { getOrgFiscalSettingsSynced, saleForSatelliteRouted, isFiscalSkipped } =
    await import("@era/satellite-kit");
  const { ensureHotelFiscalSaleQueueStore } = await import("@/lib/fiscal-sale-queue.service");
  const orgId = requestOrganizationId();
  ensureHotelFiscalSaleQueueStore();
  const fiscalSettings = getOrgFiscalSettingsSynced(orgId);
  const { ensureOpenCashShift } = await import("@/lib/services/cash-shift.service");
  const shift = await ensureOpenCashShift();

  for (const settlement of pending) {
    const balanceDue = decimalToNumber(settlement.totalDue);
    const ready = readyPrepayForFiscalSale(prepayAll, balanceDue);
    if (ready.prepaymentSum <= 0 || !ready.prepaymentParents.length) continue;

    const outcome = await saleForSatelliteRouted({
      organizationId: orgId,
      documentRef: `settle:${settlement.id}`,
      registerRef: shift.registerId,
      fiscalDeviceId: shift.fiscalDeviceId ?? undefined,
      shiftFiscalDeviceId: shift.fiscalDeviceId ?? undefined,
      orgFiscalSettings: fiscalSettings,
      prepaymentSum: ready.prepaymentSum,
      prepaymentParents: ready.prepaymentParents,
      lines: [
        {
          name: `Folio settlement ${settlement.folioId.slice(0, 8)}`,
          qty: 1,
          unitPrice: ready.prepaymentSum,
        },
      ],
      tenders: [],
      metadata: {
        settlementId: settlement.id,
        folioId: settlement.folioId,
        prepayDepositIds: ready.depositIds.join(","),
        deferredPrepayOffset: "true",
      },
    });

    if (!isFiscalSkipped(outcome) && "receiptId" in outcome) {
      const { fiscalMetadataFromOutcome } = await import("@/lib/fiscal-receipt-metadata");
      const patch = {
        fiscalReceiptId: outcome.receiptId,
        fiscalQrPayload: outcome.qrPayload ?? null,
        fiscalMetadata: fiscalMetadataFromOutcome(outcome),
      };
      await prisma.folioPayment.updateMany({
        where: { settlementId: settlement.id, paymentMethod: { in: ["CASH", "CARD"] } },
        data: patch,
      });
      await markFolioDepositsPrepayFiscallyApplied(ready.depositIds);
    }

    await prisma.folioSettlement.update({
      where: { id: settlement.id },
      data: { prepayOffsetFiscalPending: false },
    });
  }
}