import { prisma } from "@/lib/prisma";
import { enterRequestTenant } from "@/lib/request-organization";
import { addBakuDays, todayBakuYmd } from "@/lib/baku-day";
import {
  cancelFutureScheduledPastEnd,
  getPackageAssignSnapshot,
  transferBathQuota,
} from "@/domain/sanatorium/package-assign.service";
import { recalcProgramQuotas } from "@/lib/sanatorium-scheduler.service";
import { commitPackageAssign } from "@/domain/sanatorium/package-assign-commit.service";
import { deletePendingExtra, payAndScheduleExtras } from "@/domain/sanatorium/extras-assign.service";
import {
  isOverEntitlementQuota,
  syncEntitlementUsage,
} from "@/domain/sanatorium/entitlement-usage.service";
import { seedClinicEpisode } from "./seed-clinic-episode";

function ymdAt(ymd: string, hour: number): Date {
  return new Date(`${ymd}T${String(hour).padStart(2, "0")}:00:00+04:00`);
}

async function orderRow(
  episodeId: string,
  code: string,
  extra: Record<string, unknown> = {},
) {
  const seed = await prisma.clinicalEpisode.findUniqueOrThrow({
    where: { id: episodeId },
    select: { organizationId: true, patientRefId: true },
  });
  return prisma.procedureOrder.create({
    data: {
      organizationId: seed.organizationId,
      patientRefId: seed.patientRefId!,
      clinicalEpisodeId: episodeId,
      procedureCode: code,
      procedureName: code,
      scheduledAt: ymdAt(todayBakuYmd(), 11),
      endsAt: ymdAt(todayBakuYmd(), 12),
      status: "SCHEDULED",
      inPackage: true,
      packageQuotaCode: code,
      amountNet: 0,
      ...extra,
    },
  });
}

function rowStamp(rows: Array<{ id: string; status: string; inPackage: boolean; amountNet: unknown; cancelReason: string | null; paidAt: Date | null }>) {
  return rows
    .map((row) => ({
      id: row.id,
      status: row.status,
      inPackage: row.inPackage,
      amount: Number(row.amountNet),
      cancelReason: row.cancelReason,
      paid: row.paidAt != null,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

describe("package assign money and card integrity", () => {
  it("stornos a paid extra when the stay shrinks and drops the unpaid line from the bill", async () => {
    const seed = await seedClinicEpisode();
    const future = ymdAt(addBakuDays(todayBakuYmd(), 8), 11);
    const packaged = await orderRow(seed.episodeId, seed.openCode, {
      scheduledAt: future,
      inPackage: true,
      status: "SCHEDULED",
    });
    const paid = await orderRow(seed.episodeId, seed.extraCode, {
      scheduledAt: future,
      inPackage: false,
      status: "SCHEDULED",
      paidAt: new Date(),
      paymentReceiptRef: "paid-ref",
      amountNet: 18,
      packageQuotaCode: null,
    });
    const unpaid = await orderRow(seed.episodeId, seed.extraCode, {
      scheduledAt: future,
      inPackage: false,
      status: "PENDING_PAY",
      amountNet: 18,
      packageQuotaCode: null,
    });
    const shift = await prisma.clinicShift.create({
      data: { organizationId: seed.organizationId, code: `SH-${unpaid.id.slice(0, 8)}` },
    });
    const bill = await prisma.clinicReceipt.create({
      data: {
        organizationId: seed.organizationId,
        shiftId: shift.id,
        patientRefId: seed.patientRefId,
        status: "OPEN",
        channel: "LOCAL",
        amountGross: 18,
        amountNet: 18,
      },
    });
    await prisma.clinicReceiptLine.create({
      data: {
        organizationId: seed.organizationId,
        receiptId: bill.id,
        serviceCode: seed.extraCode,
        description: "unpaid extra",
        amount: 18,
        sourceType: "PROCEDURE",
        sourceId: unpaid.id,
      },
    });

    await cancelFutureScheduledPastEnd(
      seed.instanceId,
      ymdAt(addBakuDays(todayBakuYmd(), 2), 9),
      "actor-shorten",
    );

    const packagedAfter = await prisma.procedureOrder.findUniqueOrThrow({ where: { id: packaged.id } });
    const paidAfter = await prisma.procedureOrder.findUniqueOrThrow({ where: { id: paid.id } });
    const unpaidAfter = await prisma.procedureOrder.findUniqueOrThrow({ where: { id: unpaid.id } });
    expect(packagedAfter.status).toBe("CANCELLED");
    expect(packagedAfter.cancelReason).toBe("stay_shortened");
    expect(paidAfter.status).toBe("CANCELLED");
    expect(paidAfter.cancelReason).toBe("clinic_extra_reverse");
    expect(paidAfter.paidAt).not.toBeNull();
    expect(unpaidAfter.status).toBe("CANCELLED");
    expect(unpaidAfter.cancelReason).toBe("stay_shortened_unpaid");
    expect(
      await prisma.clinicReceiptLine.count({ where: { sourceId: unpaid.id } }),
    ).toBe(0);
    const storno = await prisma.satelliteAuditLog.findFirst({
      where: { entityId: paid.id, action: "EXTRA_FOLIO_REVERSE" },
    });
    expect(storno?.userId).toBe("actor-shorten");
  });

  it("rejects deletePendingExtra for another episode and keeps the row", async () => {
    const owner = await seedClinicEpisode();
    const stranger = await seedClinicEpisode();
    enterRequestTenant(owner.organizationId);
    const pending = await orderRow(owner.episodeId, owner.extraCode, {
      status: "PENDING_PAY",
      inPackage: false,
      amountNet: 10,
      packageQuotaCode: null,
    });
    await expect(
      deletePendingExtra(pending.id, { episodeId: stranger.episodeId, actorUserId: "intruder" }),
    ).rejects.toMatchObject({ code: "EPISODE_MISMATCH", status: 404 });
    const still = await prisma.procedureOrder.findUniqueOrThrow({ where: { id: pending.id } });
    expect(still.status).toBe("PENDING_PAY");
  });

  it("shows the same remaining on the card and in billing for NO_SHOW", async () => {
    for (const burns of [true, false]) {
      const seed = await seedClinicEpisode({ quotaTotal: 4, noShowBurnsQuota: burns });
      await orderRow(seed.episodeId, seed.openCode, {
        status: "NO_SHOW",
        schedulingMode: "FIXED",
        inPackage: true,
      });
      await syncEntitlementUsage({
        instanceId: seed.instanceId,
        episodeId: seed.episodeId,
        quotaCode: seed.openCode,
      });
      const card = await getPackageAssignSnapshot(seed.episodeId);
      const line = card.balances.find((row) => row.procedureCode === seed.openCode);
      const billing = await isOverEntitlementQuota({
        instanceId: seed.instanceId,
        quotaCode: seed.openCode,
      });
      expect(line?.remaining).toBe(billing.remaining);
      expect(line?.remaining).toBe(burns ? 3 : 4);
    }
  });

  it("completes a yesterday start through the procedure completion rules", async () => {
    const seed = await seedClinicEpisode({ quotaTotal: 4 });
    await prisma.procedureConsumableLine.create({
      data: {
        organizationId: seed.organizationId,
        procedureTypeId: seed.openTypeId,
        sku: "SKU-TTK-IT",
        qtyPerSession: 2,
        wasteFactor: 0,
      },
    });
    await prisma.clinicCutoverPolicy.create({
      data: { organizationId: seed.organizationId, hotelOrganizationId: "hotel-it" },
    });
    const previousFetch = global.fetch;
    const previousUrl = process.env.ORCHESTRATOR_URL;
    const previousToken = process.env.SATELLITE_EVENT_SERVICE_TOKEN;
    process.env.ORCHESTRATOR_URL = "http://127.0.0.1:9";
    process.env.SATELLITE_EVENT_SERVICE_TOKEN = "integration-token";
    global.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("channels/check")) {
        return new Response(JSON.stringify({ enabled: true }), { status: 200 });
      }
      if (url.includes("subscription")) {
        return new Response(
          JSON.stringify({
            operatingMode: {
              mode: "DEPARTMENT",
              parentOrgId: "hotel-it",
              fiscalRouting: "PARENT",
              revenueRouting: "PARENT",
            },
            settlementPolicy: {
              settlementHub: "HOTEL_FRONT_CASH",
              pendingSettlementNaPolicy: "WARN",
              hubOrganizationId: "hotel-it",
              deferWalkInToHub: false,
            },
          }),
          { status: 200 },
        );
      }
      return new Response("{}", { status: 200 });
    }) as typeof fetch;
    const yesterday = addBakuDays(todayBakuYmd(), -1);
    await prisma.clinicDayOverride.create({
      data: {
        organizationId: seed.organizationId,
        dayYmd: yesterday,
        closed: false,
        dayKind: "WORKING",
        startHour: 9,
        endHour: 18,
      },
    });
    const actor = "user-backfill";
    try {
      await commitPackageAssign(
        seed.episodeId,
        {
          lines: [{ procedureCode: seed.openCode, qty: 1 }],
          startOn: yesterday,
          startHour: 10,
        },
        actor,
      );
    } finally {
      global.fetch = previousFetch;
      if (previousUrl === undefined) delete process.env.ORCHESTRATOR_URL;
      else process.env.ORCHESTRATOR_URL = previousUrl;
      if (previousToken === undefined) delete process.env.SATELLITE_EVENT_SERVICE_TOKEN;
      else process.env.SATELLITE_EVENT_SERVICE_TOKEN = previousToken;
    }
    const placed = await prisma.procedureOrder.findMany({
      where: { clinicalEpisodeId: seed.episodeId, procedureCode: seed.openCode },
      select: {
        id: true,
        status: true,
        scheduledAt: true,
        completedByUserId: true,
        bonusEligible: true,
      },
    });
    const done = placed.find((row) => row.status === "COMPLETED");
    expect(done?.completedByUserId).toBe(actor);
    expect(done?.bonusEligible).toBe(false);
    const balance = await prisma.programProcedureBalance.findFirstOrThrow({
      where: { instanceId: seed.instanceId, procedureCode: seed.openCode },
    });
    expect(balance.quotaUsed).toBeGreaterThanOrEqual(1);
    const audit = await prisma.satelliteAuditLog.findFirst({
      where: { entityId: done?.id, action: "PROCEDURE_COMPLETE" },
    });
    expect(audit?.changesJson).toContain("SKU-TTK-IT");
    expect(audit?.changesJson).toContain("bonusEligible");
    const outbox = await prisma.consumptionOutbox.findFirst({
      where: { sourceRef: { contains: done?.id ?? "missing" } },
    });
    expect(outbox?.payloadJson).toContain("SKU-TTK-IT");
    const usage = await prisma.consumableUsage.findFirst({
      where: { sourceEntityId: done?.id ?? "missing" },
    });
    expect(usage?.idempotencyKey).toBe(`clinic-proc:${done?.id}:0`);
    expect(usage?.sku).toBe("SKU-TTK-IT");
    expect(usage?.deliveryMode).toBe("NIGHT_AUDIT");
    expect(usage?.status).toBe("RECORDED");
  });

  it("does not write when the card is read", async () => {
    const seed = await seedClinicEpisode();
    await orderRow(seed.episodeId, seed.openCode, {
      packageQuotaCode: "OTHER-QUOTA",
      status: "SCHEDULED",
      inPackage: true,
    });
    const stray = await orderRow(seed.episodeId, seed.openCode, {
      packageQuotaCode: seed.openCode,
      status: "SCHEDULED",
      inPackage: true,
    });
    await orderRow(seed.episodeId, seed.extraCode, {
      inPackage: false,
      status: "SCHEDULED",
      paidAt: null,
      amountNet: 9,
      packageQuotaCode: null,
    });
    const beforeOrders = rowStamp(
      await prisma.procedureOrder.findMany({ where: { clinicalEpisodeId: seed.episodeId } }),
    );
    const beforeBalances = await prisma.programProcedureBalance.findMany({
      where: { instanceId: seed.instanceId },
      select: { procedureCode: true, quotaUsed: true, quotaTotal: true },
    });
    await getPackageAssignSnapshot(seed.episodeId);
    const afterOrders = rowStamp(
      await prisma.procedureOrder.findMany({ where: { clinicalEpisodeId: seed.episodeId } }),
    );
    const afterBalances = await prisma.programProcedureBalance.findMany({
      where: { instanceId: seed.instanceId },
      select: { procedureCode: true, quotaUsed: true, quotaTotal: true },
    });
    expect(afterOrders).toEqual(beforeOrders);
    expect(afterBalances).toEqual(beforeBalances);
    const still = await prisma.procedureOrder.findUniqueOrThrow({ where: { id: stray.id } });
    expect(still.status).toBe("SCHEDULED");
  });

  it("does not lose parallel bath quota increments and a transfer writes no contraindication", async () => {
    const seed = await seedClinicEpisode({ quotaTotal: 4 });
    const reason = "rash after bath";
    await Promise.all([
      transferBathQuota(seed.episodeId, {
        fromCode: seed.openCode,
        toCode: seed.extraCode,
        qty: 1,
        reason,
      }),
      transferBathQuota(seed.episodeId, {
        fromCode: seed.openCode,
        toCode: seed.extraCode,
        qty: 1,
        reason,
      }),
    ]);
    const source = await prisma.programProcedureBalance.findFirstOrThrow({
      where: { instanceId: seed.instanceId, procedureCode: seed.openCode },
    });
    const moved = await prisma.programProcedureBalance.findFirstOrThrow({
      where: {
        instanceId: seed.instanceId,
        procedureCode: `XFER-${seed.openCode}--${seed.extraCode}`,
      },
    });
    expect(source.quotaTotal).toBe(2);
    expect(moved.quotaTotal).toBe(2);
    // Owner decision 2026-12-15: a quota transfer never writes a contraindication.
    expect(
      await prisma.patientContraindication.count({ where: { episodeId: seed.episodeId } }),
    ).toBe(0);
    expect(
      await prisma.programQuotaTransfer.count({
        where: { episodeId: seed.episodeId, reason },
      }),
    ).toBe(2);
  });

  it("keeps transferred units off the source after recalc and refuses a transfer past the knot", async () => {
    const seed = await seedClinicEpisode({ quotaTotal: 12 });
    const instance = await prisma.programInstance.findUniqueOrThrow({
      where: { id: seed.instanceId },
      select: { templateId: true, startsOn: true, endsOn: true },
    });
    await prisma.programTemplateQuotaKnot.create({
      data: {
        organizationId: seed.organizationId,
        templateId: instance.templateId,
        nights: 14,
        procedureCode: seed.openCode,
        qty: 12,
      },
    });
    const reason = "paraffin moved out";
    const xferCode = `XFER-${seed.openCode}--${seed.extraCode}`;
    await transferBathQuota(seed.episodeId, {
      fromCode: seed.openCode,
      toCode: seed.extraCode,
      qty: 10,
      reason,
    });
    await recalcProgramQuotas(seed.instanceId, {
      nights: 14,
      startsOn: instance.startsOn,
      endsOn: instance.endsOn,
    });
    const sourceAfterRecalc = await prisma.programProcedureBalance.findFirstOrThrow({
      where: { instanceId: seed.instanceId, procedureCode: seed.openCode },
    });
    const movedAfterRecalc = await prisma.programProcedureBalance.findFirstOrThrow({
      where: { instanceId: seed.instanceId, procedureCode: xferCode },
    });
    expect(sourceAfterRecalc.quotaTotal).toBe(2);
    expect(movedAfterRecalc.quotaTotal).toBe(10);

    await expect(
      transferBathQuota(seed.episodeId, {
        fromCode: seed.openCode,
        toCode: seed.extraCode,
        qty: 3,
        reason,
      }),
    ).rejects.toMatchObject({ code: "INSUFFICIENT_UNUSED" });
    const sourceHeld = await prisma.programProcedureBalance.findFirstOrThrow({
      where: { instanceId: seed.instanceId, procedureCode: seed.openCode },
    });
    const movedHeld = await prisma.programProcedureBalance.findFirstOrThrow({
      where: { instanceId: seed.instanceId, procedureCode: xferCode },
    });
    expect(sourceHeld.quotaTotal).toBe(2);
    expect(movedHeld.quotaTotal).toBe(10);

    await transferBathQuota(seed.episodeId, {
      fromCode: seed.openCode,
      toCode: seed.extraCode,
      qty: 2,
      reason,
    });
    const sourceDone = await prisma.programProcedureBalance.findFirstOrThrow({
      where: { instanceId: seed.instanceId, procedureCode: seed.openCode },
    });
    const movedDone = await prisma.programProcedureBalance.findFirstOrThrow({
      where: { instanceId: seed.instanceId, procedureCode: xferCode },
    });
    expect(sourceDone.quotaTotal).toBe(0);
    expect(movedDone.quotaTotal).toBe(12);
  });

  it("does not spend a receipt number when every line fails validation", async () => {
    const seed = await seedClinicEpisode();
    const seated = await orderRow(seed.episodeId, seed.extraCode, {
      status: "SCHEDULED",
      inPackage: false,
      amountNet: 12,
      packageQuotaCode: null,
    });
    const result = await payAndScheduleExtras([seated.id], "cashier");
    expect(result.paymentReceiptRef).toBe("");
    expect(result.rejected[0]?.reason).toMatch(/PENDING_PAY/);
    expect(
      await prisma.clinicReceiptSeq.count({ where: { organizationId: seed.organizationId } }),
    ).toBe(0);
  });
});
