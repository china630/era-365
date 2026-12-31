import type { Prisma } from "@prisma/client";
import type { SatelliteTransactionClient } from "@era/satellite-kit";
import {
  SATELLITE_CLINIC_CONSUMABLE_USED,
  SATELLITE_CLINIC_PROCEDURE_COMPLETED,
} from "@era/contracts";
import { assertRevenueEventForPublish } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { dispatchSatelliteEvent } from "@/lib/dispatch-satellite-event";
import { requestOrganizationId } from "@/lib/request-organization";
import { getSchedulingSettings } from "@/domain/settings/scheduling-settings";
import { resolveBillingTarget } from "@/lib/billing-router";
import { recordClinicAudit } from "@/lib/satellite-audit";
import {
  ProcedureAttendanceError,
  SYSTEM_ATTENDANCE_ACTOR,
  type AttendanceActor,
} from "@/domain/procedure/procedure-attendance.service";
import {
  AWAITING_PACKAGE_REASON,
  resolveProcedureCharge,
  logProcedureCharge,
  postProcedureFolioCharge,
} from "@/domain/procedure/procedure-charge.service";
import { resolveServiceConsumableLines } from "@/domain/procedure/service-consumable-resolver";
import { isClinicElektrawebDualRun } from "@/domain/procedure/extra-ticket";
import { commitProcedureCompletion, selectCompletionConsumables } from "@/domain/procedure/consumable-outbox-policy";

export async function completeProcedureOrder(
  orderId: string,
  actor: AttendanceActor,
  body: {
    consumableLines?: Array<{ sku: string; qty: number; description?: string }>;
    amountNet?: number;
    confirmOverQuota?: boolean;
  },
  opts?: { allowScheduled?: boolean; allowConsumableOverride?: boolean },
) {
  const order = await prisma.procedureOrder.findUnique({
    where: { id: orderId },
    include: { patientRef: true },
  });
  if (!order) throw new ProcedureAttendanceError("Procedure not found", "NOT_FOUND");
  if (order.status === "COMPLETED") return { ...order, overQuota: false, folioCharged: false };
  if (order.importedHistorical) {
    return { ...order, overQuota: false, folioCharged: false };
  }
  if (order.status === "CANCELLED" || order.status === "NO_SHOW") {
    throw new ProcedureAttendanceError(
      `Cannot complete from status ${order.status}`,
      "INVALID_TRANSITION",
    );
  }
  const fromScheduled = opts?.allowScheduled === true && order.status === "SCHEDULED";
  if (order.status !== "CHECKED_IN" && !fromScheduled) {
    throw new ProcedureAttendanceError(
      "Complete requires CHECKED_IN (guest must check in first)",
      "INVALID_TRANSITION",
    );
  }

  const charge = await resolveProcedureCharge(order);
  const settings = await getSchedulingSettings();

  if (charge.overQuota && settings.procedureOverQuotaPolicy === "BLOCK") {
    throw new Error("Procedure quota exceeded — completion blocked");
  }
  if (
    charge.overQuota &&
    settings.procedureOverQuotaPolicy === "WARN_ONLY" &&
    !body.confirmOverQuota
  ) {
    throw new Error("Procedure quota exceeded — confirm to continue");
  }

  const amountNet = body.amountNet ?? charge.amountNet;
  const { resolveBonusEligible } = await import("@/lib/doctor-bonus");
  const bonusEligible = resolveBonusEligible({ amountNet });
  const ttk = await resolveServiceConsumableLines({
    serviceKind: "PROCEDURE",
    serviceId: order.procedureTypeId,
    procedureCode: order.procedureCode,
  });
  const selected = selectCompletionConsumables({
    ttk,
    manual: body.consumableLines,
    overrideAllowed: opts?.allowConsumableOverride === true,
  });
  const lines = selected.lines;

  const { planProcedureConsumableOutbox, writeProcedureOutboxRows, flushConsumptionOutbox } =
    await import("@/domain/procedure/procedure-consumption-outbox");
  const { resolveClinicConsumableContext, writeConsumableUsageRows } = await import(
    "@/domain/procedure/service-consumable-resolver"
  );
  const { planConsumableUsageRows, procedureRevenueEventLines, shouldPublishDirectStockEvent } =
    await import("@/domain/procedure/consumable-delivery");
  const { procedureConsumableSourceRef, departmentBusinessDate } = await import(
    "@/domain/procedure/consumable-outbox-policy"
  );
  const consumableCtx = await resolveClinicConsumableContext();
  const delivery = consumableCtx.delivery;
  const stockLines = consumableCtx.stockDisabled ? [] : lines;
  const outboxRows = await planProcedureConsumableOutbox(order.id, stockLines, delivery);
  const stamped = outboxRows
    .map((row) => {
      const payload = JSON.parse(row.payloadJson) as { businessDate?: string };
      return departmentBusinessDate(payload.businessDate);
    })
    .find((value) => value != null) ?? null;
  const usageRows = requestOrganizationId()
    ? planConsumableUsageRows({
        organizationId: requestOrganizationId(),
        serviceKind: "PROCEDURE",
        serviceId: order.procedureTypeId ?? order.procedureCode,
        sourceEntityType: "PROCEDURE_ORDER",
        sourceEntityId: order.id,
        deliveryMode: delivery,
        businessDate: stamped,
        lines: stockLines,
        keyForIndex: (index) => procedureConsumableSourceRef(order.id, index),
      })
    : [];

  // Fail-closed before COMPLETED — dispatch after update cannot roll back status.
  await assertRevenueEventForPublish({
    organizationId: requestOrganizationId(),
    fromSatelliteKey: "industry_clinic",
    eventType: SATELLITE_CLINIC_PROCEDURE_COMPLETED,
  });

  const now = new Date();
  const updated = await commitProcedureCompletion<
    SatelliteTransactionClient,
    Prisma.ProcedureOrderGetPayload<{ include: { patientRef: true } }>
  >({
    transaction: (fn) => prisma.$transaction(fn),
    markCompleted: async (tx) => {
      const changed = await tx.procedureOrder.updateMany({
        where: {
          id: orderId,
          status: fromScheduled ? { in: ["CHECKED_IN", "SCHEDULED"] } : "CHECKED_IN",
        },
        data: {
          status: "COMPLETED",
          amountNet,
          bonusEligible,
          completedAt: now,
          completedByUserId: actor.userId,
        },
      });
      if (changed.count !== 1) {
        const current = await tx.procedureOrder.findUnique({
          where: { id: orderId },
          include: { patientRef: true },
        });
        if (current?.status === "COMPLETED") return current;
        throw new ProcedureAttendanceError(
          "Complete requires CHECKED_IN (guest must check in first)",
          "INVALID_TRANSITION",
        );
      }
      return tx.procedureOrder.findUniqueOrThrow({
        where: { id: orderId },
        include: { patientRef: true },
      });
    },
    writeOutbox: async (tx) => {
      await writeProcedureOutboxRows(tx, outboxRows);
      await writeConsumableUsageRows(tx, usageRows);
    },
    flush: () => flushConsumptionOutbox(),
  });

  await recordClinicAudit(
    { userId: actor.userId },
    "ProcedureOrder",
    orderId,
    "PROCEDURE_COMPLETE",
    {
      status: "COMPLETED",
      amountNet,
      overQuota: charge.overQuota,
      bonusEligible,
      consumableLineCount: lines.length,
      consumableSkus: lines.map((line) => line.sku),
      consumableOverride: selected.override,
      consumableOverrideIgnored: selected.ignoredManual,
      completedByUserId: actor.userId,
      fromScheduled,
    },
  );
  if (selected.override || selected.ignoredManual) {
    await recordClinicAudit(
      { userId: actor.userId },
      "ProcedureOrder",
      orderId,
      selected.override ? "CONSUMABLE_OVERRIDE" : "CONSUMABLE_LINES_IGNORED",
      {
        consumableSkus: lines.map((line) => line.sku),
        manualSkus: body.consumableLines?.map((line) => line.sku) ?? [],
      },
    );
  }

  await dispatchSatelliteEvent({
    type: SATELLITE_CLINIC_PROCEDURE_COMPLETED,
    globalPersonId: order.patientRef.globalPersonId ?? undefined,
    correlationId: order.id,
    payload: {
      visitId: order.visitId ?? undefined,
      patientRef: order.patientRef.refCode,
      patientOrigin: order.patientOrigin,
      procedureCode: order.procedureCode,
      amountNet,
      currency: "AZN",
      lines: procedureRevenueEventLines(delivery, lines),
      reservationId: order.reservationId ?? undefined,
      overQuota: charge.overQuota,
      procedureOrderId: order.id,
    },
  });
  if (
    !consumableCtx.stockDisabled &&
    shouldPublishDirectStockEvent(delivery, consumableCtx.department, stockLines.length)
  ) {
    await dispatchSatelliteEvent({
      type: SATELLITE_CLINIC_CONSUMABLE_USED,
      correlationId: order.id,
      payload: {
        serviceKind: "PROCEDURE",
        sourceEntityId: order.id,
        lines: stockLines.map((line) => ({
          sku: line.sku,
          qty: line.qty,
          ...(line.description ? { description: line.description } : {}),
        })),
      },
    });
  }

  const billingTarget = await resolveBillingTarget(order.patientOrigin);
  const shouldChargeFolio =
    billingTarget === "HOTEL_FOLIO" &&
    !!order.reservationId &&
    (!charge.overQuota || settings.procedureOverQuotaPolicy === "CHARGE_FOLIO");

  const ticketId = `clinic-proc-${order.id}`;
  if (
    shouldChargeFolio &&
    order.reservationId &&
    !(await isClinicElektrawebDualRun()) &&
    !order.extraTicketIssuedAt
  ) {
    await postProcedureFolioCharge({
      reservationId: order.reservationId,
      amount: amountNet,
      description: charge.overQuota
        ? `Over-quota procedure ${order.procedureCode}`
        : `Procedure ${order.procedureCode}`,
      externalTicketId: ticketId,
      procedureCode: order.procedureCode,
      qty: order.quantity,
    });
  }

  const logChannel = shouldChargeFolio
    ? "HOTEL_FOLIO"
    : settings.procedureOverQuotaPolicy === "BLOCK"
      ? "BLOCKED"
      : amountNet > 0 || charge.overQuota
        ? "LOCAL"
        : "WARN_ONLY";
  await logProcedureCharge({
    procedureOrderId: order.id,
    patientRefId: order.patientRefId,
    reservationId: order.reservationId,
    procedureCode: order.procedureCode,
    procedureName: order.procedureName,
    amountNet,
    overQuota: charge.overQuota,
    channel: logChannel,
    externalTicketId: shouldChargeFolio ? ticketId : null,
    forceLog: charge.reason === AWAITING_PACKAGE_REASON,
  });

  // Retail HTTP stock-write-off retired (CLI-47): Finance owns TTK via event bus.

  return { ...updated, overQuota: charge.overQuota, folioCharged: !!shouldChargeFolio };
}

/**
 * Auto-complete CHECKED_IN orders whose factual cabin end has passed.
 * Prefer `actualEndsAt` (written on check-in); plan `endsAt` is only a
 * fallback for rows that never got a factual stamp.
 * Triggers: nurse board lazy load + cron catch-all.
 */
export async function autoCompleteElapsedCheckedIn(now = new Date()): Promise<{
  completed: number;
  failed: number;
  errors: Array<{ id: string; error: string }>;
}> {
  const candidates = await prisma.procedureOrder.findMany({
    where: { status: "CHECKED_IN" },
    include: {
      procedureType: { select: { durationMin: true } },
    },
    take: 200,
    orderBy: { scheduledAt: "asc" },
  });

  let completed = 0;
  let failed = 0;
  const errors: Array<{ id: string; error: string }> = [];

  for (const order of candidates) {
    const durationMin = order.procedureType?.durationMin ?? 15;
    const endsAt =
      order.actualEndsAt ??
      order.endsAt ??
      new Date(order.scheduledAt.getTime() + durationMin * 60_000);
    if (endsAt.getTime() > now.getTime()) continue;

    try {
      await completeProcedureOrder(order.id, SYSTEM_ATTENDANCE_ACTOR, {
        confirmOverQuota: true,
      });
      completed += 1;
    } catch (err) {
      failed += 1;
      errors.push({
        id: order.id,
        error: err instanceof Error ? err.message : "auto-complete failed",
      });
    }
  }

  return { completed, failed, errors };
}
