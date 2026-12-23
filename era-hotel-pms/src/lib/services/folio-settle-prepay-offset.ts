import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";
import { decimalToNumber } from "@/lib/decimal";
import {
  clearSettlePrepayOffsetPending,
  markFolioDepositsPrepayFiscallyApplied,
  readyPrepayForFiscalSale,
  reservationPrepayForFiscalSale,
  settlePrepayOffsetDocumentRef,
} from "@/lib/services/folio-prepay-sum";

/** After prepay deposit long_id is ready, issue deferred offset sales. */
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

  const { getOrgFiscalSettingsSynced, saleForSatelliteRouted, isFiscalSkipped, FiscalError, FISCAL_ERROR } =
    await import("@era/satellite-kit");
  const { ensureHotelFiscalSaleQueueStore } = await import("@/lib/fiscal-sale-queue.service");
  const orgId = requestOrganizationId();
  ensureHotelFiscalSaleQueueStore();
  const fiscalSettings = getOrgFiscalSettingsSynced(orgId);
  const { ensureOpenCashShift } = await import("@/lib/services/cash-shift.service");
  const shift = await ensureOpenCashShift();

  for (const settlement of pending) {
    const goodsTotal =
      settlement.prepayOffsetFiscalAmount != null
        ? decimalToNumber(settlement.prepayOffsetFiscalAmount)
        : decimalToNumber(settlement.totalDue);
    const ready = readyPrepayForFiscalSale(prepayAll, goodsTotal);
    if (ready.prepaymentSum <= 0 || !ready.prepaymentParents.length) continue;

    const prepaymentSum = Math.min(ready.prepaymentSum, goodsTotal);
    if (prepaymentSum <= 0) continue;

    try {
      const outcome = await saleForSatelliteRouted({
        organizationId: orgId,
        documentRef: settlePrepayOffsetDocumentRef(settlement.id),
        registerRef: shift.registerId,
        fiscalDeviceId: shift.fiscalDeviceId ?? undefined,
        shiftFiscalDeviceId: shift.fiscalDeviceId ?? undefined,
        orgFiscalSettings: fiscalSettings,
        prepaymentSum,
        prepaymentParents: ready.prepaymentParents,
        lines: [
          {
            name: `Folio prepay offset ${settlement.folioId.slice(0, 8)}`,
            qty: 1,
            unitPrice: goodsTotal,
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

      if (isFiscalSkipped(outcome)) continue;

      if ("receiptId" in outcome) {
        await markFolioDepositsPrepayFiscallyApplied(ready.depositIds);
        await clearSettlePrepayOffsetPending(settlement.id);
      }
    } catch (e) {
      if (e instanceof FiscalError && e.code === FISCAL_ERROR.SALE_WAITING_REGISTER) {
        continue;
      }
      throw e;
    }
  }
}

/** Queue completion: offset sale finished after drain. */
export async function completeDeferredSettlePrepayOffset(ctx: {
  documentRef: string;
  saleInput: import("@era/fiscal").SaleInput;
}): Promise<boolean> {
  if (!ctx.documentRef.startsWith("settle-prepay-offset:")) return false;
  const settlementId = ctx.documentRef.slice("settle-prepay-offset:".length);
  const meta = ctx.saleInput.metadata as { prepayDepositIds?: string } | undefined;
  const ids =
    meta?.prepayDepositIds
      ?.split(",")
      .map((id) => id.trim())
      .filter(Boolean) ?? [];
  if (ids.length) await markFolioDepositsPrepayFiscallyApplied(ids);
  await clearSettlePrepayOffsetPending(settlementId);
  return true;
}