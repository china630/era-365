import { prisma } from '@/lib/prisma';
import { requestOrganizationId } from '@/lib/request-organization';
import { createAllocationOnce, folioBalance, postPayment } from '@/lib/services/folio.service';
import { toDecimal, decimalToNumber } from '@/lib/decimal';
import type { PaymentMethod } from '@prisma/client';
import { captureAuthorization } from '@/lib/services/card-auth.service';
import { moveHeldDepositsOntoFolio } from '@/lib/services/folio-deposit.service';
import { getSecret } from "@era/satellite-kit/secrets";

const CP_URL = process.env.CONTROL_PLANE_URL?.replace(/\/$/, '');

function platformToken(): string {
  return (
    getSecret("CONTROL_PLANE_SERVICE_TOKEN").trim() ||
    getSecret("SATELLITE_EVENT_SERVICE_TOKEN").trim()
  );
}

async function burnLoyaltyPoints(customerRef: string, points: number, idempotencyKey: string) {
  const orgId = requestOrganizationId();
  const CP_TOKEN = platformToken();
  if (!CP_URL || !CP_TOKEN || !orgId || orgId === 'demo-org') {
    return { burned: points, mode: 'mock' as const };
  }
  const res = await fetch(`${CP_URL}/api/platform/loyalty/v1/points/burn`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${CP_TOKEN}`,
      'Content-Type': 'application/json',
      'X-Organization-Id': orgId,
    },
    body: JSON.stringify({ customerRef, points, idempotencyKey, reason: 'folio_settlement' }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Loyalty burn failed: ${text}`);
  }
  return res.json();
}

export type SettlementLine = {
  method: PaymentMethod;
  amount: number;
  registerRef?: string;
  bankReference?: string;
  bankTerminalId?: string;
  loyaltyCustomerRef?: string;
  authorizationId?: string;
};

async function allocatePaymentFifo(folioId: string, paymentId: string, amount: number) {
  const charges = await prisma.folioCharge.findMany({
    where: { folioId },
    orderBy: [{ businessDate: 'asc' }, { id: 'asc' }],
    include: { paymentAllocations: true },
  });
  let left = amount;
  for (const charge of charges) {
    if (left <= 0.009) break;
    const gross = decimalToNumber(charge.amount) * charge.qty;
    if (gross <= 0.009) continue;
    const already = charge.paymentAllocations.reduce((sum, row) => sum + decimalToNumber(row.amount), 0);
    const open = gross - already;
    if (open <= 0.009) continue;
    const take = Math.min(open, left);
    await createAllocationOnce({
      paymentId,
      chargeId: charge.id,
      amount: toDecimal(Math.round(take * 100) / 100),
    });
    left -= take;
  }
}

export async function settleFolio(input: {
  folioId: string;
  lines: SettlementLine[];
  discountAmount?: number;
  discountDescription?: string;
  applyDeposits?: boolean;
  createdByUserId?: string;
  auditRequest?: Request;
}) {
  const folio = await prisma.folio.findUnique({
    where: { id: input.folioId },
    include: { charges: true, payments: true, reservation: { include: { guest: true } } },
  });
  if (!folio) throw new Error('Folio not found');
  if (folio.status !== 'OPEN') throw new Error('Folio is not open');

  if (input.discountAmount && input.discountAmount > 0) {
    const { postDiscount } = await import('@/lib/services/folio.service');
    await postDiscount({
      reservationId: folio.reservationId,
      amount: input.discountAmount,
      description: input.discountDescription ?? 'Settlement discount',
      audit: { userId: input.createdByUserId, request: input.auditRequest },
    });
  }

  if (input.lines.some((l) => l.method === 'DEPOSIT')) {
    throw new Error('DEPOSIT_INTAKE_CLOSED');
  }
  if (input.applyDeposits) {
    await moveHeldDepositsOntoFolio(folio.reservationId);
  }

  const refreshed = await prisma.folio.findUnique({
    where: { id: input.folioId },
    include: { charges: true, payments: true, reservation: { include: { guest: true } } },
  });
  if (!refreshed) throw new Error('Folio not found');

  const balance = folioBalance(refreshed.charges, refreshed.payments);
  const cashLines = input.lines.filter((l) => l.method !== 'DEPOSIT');
  const lineSum = cashLines.reduce((s, l) => s + l.amount, 0);
  if (lineSum + 0.01 < balance) {
    throw new Error(
      `Settlement total ${lineSum.toFixed(2)} is less than balance ${balance.toFixed(2)}`,
    );
  }

  // Cash / fiscal / loyalty run outside a DB transaction so the first settle
  // does not hit interactive timeout when opening a shift or calling KKM.
  const settlement = await prisma.folioSettlement.create({
    data: {
      reservationId: refreshed.reservationId,
      folioId: refreshed.id,
      totalDue: toDecimal(balance),
      status: 'OPEN',
    },
  });

  try {
    const { getOrgFiscalSettingsSynced, saleForSatelliteRouted, isFiscalSkipped, FiscalError, FISCAL_ERROR } =
      await import('@era/satellite-kit');
    const { ensureHotelFiscalSaleQueueStore } = await import('@/lib/fiscal-sale-queue.service');
    const {
      reservationPrepayForFiscalSale,
      markFolioDepositsPrepayFiscallyApplied,
      readyPrepayForFiscalSale,
      prepayOffsetAmountForFolio,
      folioChargeGross,
    } = await import('@/lib/services/folio-prepay-sum');
    const orgId = requestOrganizationId();
    ensureHotelFiscalSaleQueueStore();
    const fiscalSettings = getOrgFiscalSettingsSynced(orgId);
    const fiscalTenderLines = cashLines.filter((l) => l.method === 'CASH' || l.method === 'CARD');
    const chargeTotal = folioChargeGross(refreshed.charges);
    const prepayAll = await reservationPrepayForFiscalSale(refreshed.reservationId);
    const prepayOffsetTotal = prepayOffsetAmountForFolio(prepayAll, chargeTotal);
    const prepayFiscalBlockedByQueue = prepayAll.pendingDepositIds.length > 0;
    const readyPrepay = prepayFiscalBlockedByQueue
      ? { prepaymentSum: 0, prepaymentParents: [] as string[], depositIds: [] as string[] }
      : readyPrepayForFiscalSale(prepayAll, chargeTotal);
    const prepaymentSum = readyPrepay.prepaymentSum;
    const prepaymentParents = readyPrepay.prepaymentParents;
    const prepayDepositIds = readyPrepay.depositIds;
    const prepayOffsetMustDefer =
      prepayOffsetTotal > 0.01 && prepayFiscalBlockedByQueue;

    let sharedFiscal:
      | {
          fiscalReceiptId: string | null;
          fiscalQrPayload: string | null;
          fiscalMetadata?: import('@prisma/client').Prisma.InputJsonValue;
        }
      | undefined;
    let sharedFiscalDeferred = false;

    const useSingleMixedReceipt =
      fiscalSettings.mixedTenderReceiptMode === 'SINGLE' &&
      fiscalTenderLines.length > 1 &&
      new Set(fiscalTenderLines.map((l) => l.method)).size > 1;

    const tenderTotal = fiscalTenderLines.reduce((s, l) => s + l.amount, 0);
    const prepayOnlyFiscal =
      prepayOffsetTotal > 0 &&
      !prepayFiscalBlockedByQueue &&
      fiscalTenderLines.length === 0;
    const useSharedFiscalReceipt = useSingleMixedReceipt || prepayOnlyFiscal;
    const sharedFiscalGoodsTotal =
      Math.round(Math.min(chargeTotal, tenderTotal + prepaymentSum) * 100) / 100;

    if (prepayOffsetMustDefer) {
      await prisma.folioSettlement.update({
        where: { id: settlement.id },
        data: {
          prepayOffsetFiscalPending: true,
          prepayOffsetFiscalAmount: toDecimal(prepayOffsetTotal),
        },
      });
    }

    if (useSharedFiscalReceipt && sharedFiscalGoodsTotal > 0) {
      const { ensureOpenCashShift } = await import('@/lib/services/cash-shift.service');
      const shift = await ensureOpenCashShift();
      try {
        const outcome = await saleForSatelliteRouted({
          organizationId: orgId,
          documentRef: `settle:${settlement.id}`,
          registerRef: shift.registerId,
          fiscalDeviceId: shift.fiscalDeviceId ?? undefined,
          shiftFiscalDeviceId: shift.fiscalDeviceId ?? undefined,
          orgFiscalSettings: fiscalSettings,
          prepaymentSum: prepaymentSum > 0 ? prepaymentSum : undefined,
          prepaymentParents:
            prepaymentParents.length > 0 ? prepaymentParents : undefined,
          lines: [
            {
              name: `Folio settlement ${refreshed.id.slice(0, 8)}`,
              qty: 1,
              unitPrice: sharedFiscalGoodsTotal,
            },
          ],
          tenders: fiscalTenderLines.map((l) => ({
            method: l.method,
            amount: l.amount,
            rrn: l.bankReference,
          })),
          metadata: {
            settlementId: settlement.id,
            folioId: refreshed.id,
            prepayDepositIds: prepayDepositIds.join(','),
          },
        });
        if (!isFiscalSkipped(outcome) && 'receiptId' in outcome) {
          const { fiscalMetadataFromOutcome } = await import('@/lib/fiscal-receipt-metadata');
          sharedFiscal = {
            fiscalReceiptId: outcome.receiptId,
            fiscalQrPayload: outcome.qrPayload ?? null,
            fiscalMetadata: fiscalMetadataFromOutcome(outcome),
          };
          if (prepayDepositIds.length) {
            await markFolioDepositsPrepayFiscallyApplied(prepayDepositIds);
          }
        }
      } catch (e) {
        if (
          e instanceof FiscalError &&
          e.code === FISCAL_ERROR.SALE_WAITING_REGISTER
        ) {
          sharedFiscalDeferred = true;
        } else {
          throw e;
        }
      }
    }

    let prepayAppliedOnTenders = false;

    for (const line of cashLines) {
      if (line.method === 'LOYALTY_POINTS') {
        const ref =
          line.loyaltyCustomerRef ??
          refreshed.reservation.guest.phone ??
          refreshed.reservation.guest.id;
        await burnLoyaltyPoints(ref, Math.ceil(line.amount), `settle-${settlement.id}-${line.method}`);
      }

      if (line.method === 'CARD' && line.authorizationId) {
        await captureAuthorization(line.authorizationId, line.amount);
      }

      const isFiscalLine = line.method === 'CASH' || line.method === 'CARD';
      const payment = await postPayment({
        folioId: refreshed.id,
        amount: line.amount,
        paymentMethod: line.method,
        registerRef: line.registerRef,
        bankReference: line.bankReference,
        bankTerminalId: line.bankTerminalId,
        createdByUserId: input.createdByUserId,
        auditRequest: input.auditRequest,
        skipFiscal: Boolean((sharedFiscal || sharedFiscalDeferred) && isFiscalLine),
        ...(sharedFiscal && isFiscalLine ? sharedFiscal : {}),
        prepaymentSum:
          !sharedFiscal &&
          !sharedFiscalDeferred &&
          isFiscalLine &&
          prepaymentSum > 0 &&
          !prepayAppliedOnTenders
            ? prepaymentSum
            : undefined,
        prepaymentParents:
          !sharedFiscal &&
          !sharedFiscalDeferred &&
          isFiscalLine &&
          prepaymentSum > 0 &&
          !prepayAppliedOnTenders
            ? prepaymentParents
            : undefined,
        prepayDepositIds:
          !sharedFiscal &&
          !sharedFiscalDeferred &&
          isFiscalLine &&
          prepaymentSum > 0 &&
          !prepayAppliedOnTenders
            ? prepayDepositIds
            : undefined,
        fiscalGoodsTotal:
          !sharedFiscal &&
          !sharedFiscalDeferred &&
          isFiscalLine &&
          prepaymentSum > 0 &&
          !prepayAppliedOnTenders
            ? line.amount + prepaymentSum
            : !sharedFiscal &&
                !sharedFiscalDeferred &&
                isFiscalLine
              ? line.amount
              : undefined,
      });
      if (
        isFiscalLine &&
        !sharedFiscal &&
        !sharedFiscalDeferred &&
        prepaymentSum > 0
      ) {
        prepayAppliedOnTenders = true;
      }
      await allocatePaymentFifo(refreshed.id, payment.id, line.amount);

      await prisma.folioPayment.update({
        where: { id: payment.id },
        data: { settlementId: settlement.id },
      });
    }

    const result = await prisma.folioSettlement.update({
      where: { id: settlement.id },
      data: { status: 'COMPLETED', completedAt: new Date() },
    });

    const { syncTourBookingsAfterFolioSettle, usedGuestTender } = await import(
      '@/lib/services/tour.service'
    );
    await syncTourBookingsAfterFolioSettle(
      input.folioId,
      usedGuestTender(cashLines.map((l) => l.method)),
    );
    return result;
  } catch (err) {
    await prisma.folioSettlement.update({
      where: { id: settlement.id },
      data: { status: 'OPEN' },
    }).catch(() => undefined);
    throw err;
  }
}

export async function listSettlements(reservationId: string) {
  return prisma.folioSettlement.findMany({
    where: { reservationId },
    include: { payments: true },
    orderBy: { createdAt: 'desc' },
  });
}

export async function getFolioSettlementPreview(folioId: string) {
  const folio = await prisma.folio.findUnique({
    where: { id: folioId },
    include: { charges: true, payments: true },
  });
  if (!folio) throw new Error('Folio not found');
  const held = await prisma.folioDeposit.aggregate({
    where: { reservationId: folio.reservationId, status: 'HELD' },
    _sum: { amount: true },
  });
  return {
    balance: folioBalance(folio.charges, folio.payments),
    heldDeposits: held._sum.amount != null ? decimalToNumber(held._sum.amount) : 0,
  };
}
