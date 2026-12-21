import type { LabOrderStatus, Prisma } from "@prisma/client";
import { assertTenantRawOrganizationId } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { bakuDayBounds, bakuDateKey } from "@/lib/baku-day";
import { labAwaitingPaymentDenied } from "@/domain/lab/lab-order-pay-gate";
import { labCollectDenied, labPublishDenied } from "@/lib/lab-order-status-gates";
import {
  decideRelease,
  effectiveAutoPublish,
  type ReleasePolicyItem,
} from "@/domain/lab/lab-release-policy";
import { effectiveAnalyteDecimals, roundLabValue } from "@/domain/lab/lab-value-format";
import { resolveAnalyteCode } from "@/domain/lis/lis-analyte-resolver";
import { storeDeviceLines, type StoreDeviceLineInput } from "@/domain/lab/lab-device-results.service";
import { fulfillOrderFromStorage } from "@/domain/lab/lab-order-fulfill-from-storage.service";
import { publishLabOrder } from "@/domain/lab/lab-order-write.service";
import { getDefaultTenant } from "@/domain/settings/settings.service";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { enqueueDistribution } from "@/domain/lab/lab-distribution-enqueue.service";
import { rawResultWaitsForExplicitSend, resolveSendPolicy } from "@/domain/lab/lab-send-policy";
import { preferOrderForSample } from "@/domain/lab/lab-sample-card";
import {
  applyRawToItem,
  syncOrderStatusAfterResults,
  type LabApplyTx,
} from "@/domain/lab/lab-apply-raw.service";
import { findOrderItemForAnalyte } from "@/domain/lab/lab-panel-instance";
import { closedOrderReason, findClosedOrderForAnalyte } from "@/domain/lab/lab-closed-order";

const OPEN_STATUSES: LabOrderStatus[] = ["ORDERED", "COLLECTED", "IN_PROGRESS", "RESULT_READY"];
const OPEN_STATUS_SET = new Set<LabOrderStatus>(OPEN_STATUSES);

function applyUnit(value: string, factor: number | null, offset: number | null, alreadyConverted: boolean): string {
  if (alreadyConverted || factor == null) return value;
  const n = Number(value);
  if (!Number.isFinite(n)) return value;
  return String(n * factor + (offset ?? 0));
}

async function lockPatientDistribution(organizationId: string, patientRefId: string): Promise<void> {
  const orgId = assertTenantRawOrganizationId(organizationId);
  const key = Math.abs(
    Number(
      BigInt(
        `0x${Buffer.from(`${orgId}:${patientRefId}`).toString("hex").slice(0, 12)}`,
      ),
    ),
  );
  await prisma.$executeRaw`
    SELECT pg_advisory_xact_lock(${key})
    FROM (SELECT ${orgId}::text AS organization_id) AS _tenant
    WHERE _tenant.organization_id = ${orgId}`;
}

type CandidateOrder = Prisma.LabOrderGetPayload<{
  include: {
    items: {
      include: {
        diagnosticService: { include: { analytes: true } };
        results: true;
      };
    };
  };
}>;

async function listCandidateOrders(
  organizationId: string,
  patientRefId: string,
  analyteCode: string,
  anchor: Date,
  visitId: string | null,
  clinicalEpisodeId: string | null,
): Promise<CandidateOrder[]> {
  const day = bakuDateKey(anchor);
  const { start, end } = bakuDayBounds(day);
  const orders = await prisma.labOrder.findMany({
    where: {
      organizationId,
      patientRefId,
      status: { in: OPEN_STATUSES },
      OR: [
        visitId ? { visitId } : undefined,
        clinicalEpisodeId ? { clinicalEpisodeId } : undefined,
        { createdAt: { gte: start, lt: end } },
      ].filter(Boolean) as Prisma.LabOrderWhereInput[],
    },
    include: {
      items: {
        include: {
          diagnosticService: { include: { analytes: true } },
          results: true,
        },
        orderBy: { sortOrder: "asc" },
      },
    },
    orderBy: { createdAt: "asc" },
  });
  return orders.filter((order) => {
    if (order.status === "PUBLISHED" || order.status === "COMPLETED" || order.status === "CANCELLED") {
      return false;
    }
    return order.items.some(
      (it) =>
        it.diagnosticService?.analytes.some((a) => a.code === analyteCode) &&
        !it.results.some((r) => r.code === analyteCode),
    );
  });
}

async function orderIdAlreadyUsedForSample(
  organizationId: string,
  patientRefId: string,
  sampleKey: string | null,
): Promise<string | null> {
  const key = sampleKey?.trim();
  if (!key) return null;
  const prev = await prisma.labRawResult.findFirst({
    where: {
      organizationId,
      patientRefId,
      sampleKey: key,
      labOrderIdHint: { not: null },
    },
    orderBy: { receivedAt: "asc" },
    select: { labOrderIdHint: true },
  });
  return prev?.labOrderIdHint ?? null;
}

function pickOrder(candidates: CandidateOrder[]): { order: CandidateOrder | null; ambiguous: boolean } {
  if (candidates.length === 0) return { order: null, ambiguous: false };
  if (candidates.length === 1) return { order: candidates[0]!, ambiguous: false };
  // Oldest-first open instance (v0.4.6); same-minute ties → ambiguous.
  const sorted = [...candidates].sort((a, b) => {
    const dt = a.createdAt.getTime() - b.createdAt.getTime();
    if (dt !== 0) return dt;
    return a.id.localeCompare(b.id);
  });
  const oldest = sorted[0]!;
  const oldestMin = Math.floor(oldest.createdAt.getTime() / 60_000);
  const sameMinute = sorted.filter(
    (o) => Math.floor(o.createdAt.getTime() / 60_000) === oldestMin,
  );
  if (sameMinute.length > 1) {
    return { order: null, ambiguous: true };
  }
  return { order: oldest, ambiguous: false };
}

async function resolveDecimals(
  organizationId: string,
  analyteCode: string,
  mapDecimals: number | null,
): Promise<number> {
  const panel = await prisma.diagnosticAnalyte.findFirst({
    where: { organizationId, code: analyteCode },
    select: { decimals: true },
  });
  const dict = await prisma.analyteDictionary.findUnique({
    where: { code: analyteCode },
    select: { decimals: true },
  });
  return effectiveAnalyteDecimals(mapDecimals, panel?.decimals, dict?.decimals);
}

export async function distributeForPatient(organizationId: string, patientRefId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await lockPatientDistribution(organizationId, patientRefId);
  });

  const contextOrder = await prisma.labOrder.findFirst({
    where: {
      organizationId,
      patientRefId,
      status: { in: OPEN_STATUSES },
    },
    orderBy: { createdAt: "desc" },
    select: { visitId: true, clinicalEpisodeId: true },
  });
  const visitId = contextOrder?.visitId ?? null;
  const episodeId = contextOrder?.clinicalEpisodeId ?? null;

  const pending = await prisma.labRawResult.findMany({
    where: {
      organizationId,
      patientRefId,
      supersededAt: null,
      distState: { in: ["PENDING", "WAITING_PAYMENT"] },
    },
    orderBy: { receivedAt: "asc" },
  });

  const patient = await prisma.patientRef.findFirst({
    where: { id: patientRefId, organizationId },
    select: { id: true },
  });
  if (!patient) return;

  for (const raw of pending) {
    let device: {
      id: string;
      vendor: string | null;
      model: string | null;
      protocol: string | null;
      deviceTypeId: string | null;
    } | null = null;
    if (raw.lisDeviceId) {
      device = await prisma.lisDevice.findFirst({
        where: { id: raw.lisDeviceId, organizationId },
        select: { id: true, vendor: true, model: true, protocol: true, deviceTypeId: true },
      });
    } else if (raw.connectorId && raw.deviceName?.trim()) {
      device = await prisma.lisDevice.findFirst({
        where: {
          organizationId,
          connectorId: raw.connectorId,
          name: { equals: raw.deviceName.trim(), mode: "insensitive" },
        },
        select: { id: true, vendor: true, model: true, protocol: true, deviceTypeId: true },
      });
      if (device) {
        await prisma.labRawResult.update({
          where: { id: raw.id },
          data: { lisDeviceId: device.id },
        });
        raw.lisDeviceId = device.id;
      }
    }

    let resolved = raw.lisDeviceId
      ? await resolveAnalyteCode({
          organizationId,
          orgDeviceId: raw.lisDeviceId,
          vendor: raw.vendor ?? device?.vendor,
          model: raw.model ?? device?.model,
          firmware: raw.firmware,
          protocol: raw.protocol ?? device?.protocol,
          deviceTypeId: device?.deviceTypeId,
          deviceKey: raw.deviceName,
          deviceCode: raw.deviceCode,
          deviceName: raw.deviceObxName ?? raw.deviceName,
          unit: raw.unitRaw,
        })
      : null;

    if (!resolved && raw.source === "MANUAL") {
      const manualCode = (raw.analyteCode || raw.deviceCode || "").trim();
      if (manualCode) {
        const dict = await prisma.analyteDictionary.findUnique({
          where: { code: manualCode },
          select: { code: true, decimals: true, status: true },
        });
        if (dict && dict.status !== "DEPRECATED") {
          resolved = {
            kind: "resolved",
            analyteCode: dict.code,
            unitFactor: null,
            unitOffset: null,
            decimals: dict.decimals,
            source: "platform",
            aliasId: null,
          };
        } else {
          const panelAnalyte = await prisma.diagnosticAnalyte.findFirst({
            where: { organizationId, code: manualCode },
            select: { code: true, decimals: true },
          });
          if (panelAnalyte) {
            resolved = {
              kind: "resolved",
              analyteCode: panelAnalyte.code,
              unitFactor: null,
              unitOffset: null,
              decimals: panelAnalyte.decimals,
              source: "tenant",
              aliasId: null,
            };
          }
        }
      }
    }

    if (!resolved) {
      await prisma.labRawResult.update({
        where: { id: raw.id },
        data: { distState: "UNRECOGNIZED", distReason: raw.lisDeviceId ? "NO_CODE_MAP" : "NO_DEVICE" },
      });
      continue;
    }

    if (resolved.kind === "ignored") {
      await prisma.labRawResult.update({
        where: { id: raw.id },
        data: { distState: "IGNORED", distributedAt: new Date() },
      });
      continue;
    }

    if (resolved.kind !== "resolved") {
      await prisma.labRawResult.update({
        where: { id: raw.id },
        data: { distState: "UNRECOGNIZED", distReason: "NO_CODE_MAP" },
      });
      continue;
    }

    const converted = applyUnit(
      raw.valueRaw,
      resolved.unitFactor,
      resolved.unitOffset,
      raw.unitConverted,
    );
    const decimals = await resolveDecimals(organizationId, resolved.analyteCode, resolved.decimals);
    const valueNorm = roundLabValue(converted, decimals);

    const candidates = await listCandidateOrders(
        organizationId,
        patientRefId,
        resolved.analyteCode,
        raw.observedAt,
        visitId,
        episodeId,
      );
    const sampleOrderId = await orderIdAlreadyUsedForSample(
      organizationId,
      patientRefId,
      raw.sampleKey,
    );
    const pinned = preferOrderForSample(candidates, sampleOrderId);
    const picked = pickOrder(candidates);
    const order = pinned.pinned ? pinned.order : picked.order;
    const ambiguous = pinned.pinned ? false : picked.ambiguous;

    if (ambiguous) {
      await prisma.labRawResult.update({
          where: { id: raw.id },
          data: {
            analyteCode: resolved.analyteCode,
            valueNorm,
            unitNorm: raw.unitRaw,
            distState: "AMBIGUOUS",
          },
      });
      continue;
    }

    if (!order) {
        const storageLine: StoreDeviceLineInput = {
          organizationId,
          patientRefId,
          visitId,
          clinicalEpisodeId: episodeId,
          lisDeviceId: raw.lisDeviceId,
          deviceName: raw.deviceName,
          connectorId: raw.connectorId,
          deviceCode: raw.deviceCode,
          analyteCode: resolved.analyteCode,
          recognition: "RECOGNIZED",
          value: valueNorm,
          unit: raw.unitRaw ?? undefined,
          observedAt: raw.observedAt,
          idempotencyKey: raw.dedupeKey,
        };
        const stored = await storeDeviceLines([storageLine]);
        const deviceResultId = stored.storedIds[0] ?? null;
      // The result is kept in storage and never overwrites a closed order. Mark the reason so the
      // connector can show «Bağlanıb» and stop resending the row.
      const closedOrder = await findClosedOrderForAnalyte({
        organizationId,
        patientRefId,
        analyteCode: resolved.analyteCode,
        anchor: raw.observedAt,
        visitId,
        clinicalEpisodeId: episodeId,
      });
      await prisma.labRawResult.update({
        where: { id: raw.id },
        data: {
          analyteCode: resolved.analyteCode,
          valueNorm,
          unitNorm: raw.unitRaw,
          distState: "STORED",
          distReason: closedOrder ? closedOrderReason(closedOrder.status) : null,
          labDeviceResultId: deviceResultId,
          distributedAt: new Date(),
        },
      });
      continue;
    }

    const unpaid = labAwaitingPaymentDenied(order);
    if (unpaid) {
      await prisma.labRawResult.update({
          where: { id: raw.id },
          data: {
            analyteCode: resolved.analyteCode,
            valueNorm,
            distState: "WAITING_PAYMENT",
          },
      });
      continue;
    }

    const { item, ambiguous: itemAmbiguous } = findOrderItemForAnalyte(order, resolved.analyteCode);
    if (itemAmbiguous) {
      await prisma.labRawResult.update({
        where: { id: raw.id },
        data: {
          analyteCode: resolved.analyteCode,
          valueNorm,
          unitNorm: raw.unitRaw,
          distState: "AMBIGUOUS",
        },
      });
      continue;
    }
    if (!item) {
      await prisma.labRawResult.update({
        where: { id: raw.id },
        data: { distState: "UNRECOGNIZED", distReason: "NO_ITEM" },
      });
      continue;
    }

    // Manual send mode waits for Göndər. Connector hand entry (protocol MANUAL) uses the same gate.
    const policy = await resolveSendPolicy({
      organizationId,
      lisDeviceId: raw.lisDeviceId,
      serviceCode: item.diagnosticService?.code ?? item.serviceCode,
    });
    if (
      rawResultWaitsForExplicitSend(
        { source: raw.source, protocol: raw.protocol },
        policy.mode,
      )
    ) {
      await prisma.labRawResult.update({
        where: { id: raw.id },
        data: {
          analyteCode: resolved.analyteCode,
          valueNorm,
          unitNorm: raw.unitRaw,
          distState: "AWAITING_SEND",
          labOrderIdHint: order.id,
        },
      });
      continue;
    }

    if (order.status === "ORDERED" && !labCollectDenied(order.status)) {
      await prisma.labOrder.update({
        where: { id: order.id },
        data: { status: "COLLECTED", collectedAt: raw.observedAt },
      });
    }

    const applied = await prisma.$transaction(async (tx) =>
      applyRawToItem(tx as LabApplyTx, {
        organizationId,
        raw: {
          id: raw.id,
          valueRaw: raw.valueRaw,
          valueNorm,
          unitRaw: raw.unitRaw,
          source: raw.source,
          lisDeviceId: raw.lisDeviceId,
          enteredByUserId: raw.enteredByUserId,
          observedAt: raw.observedAt,
        },
        labOrderItemId: item.id,
        analyteCode: resolved.analyteCode,
      }),
    );
    if (applied.outcome === "conflict" || applied.outcome === "noop") {
      continue;
    }

    await syncOrderStatusAfterResults(order.id);

    const refreshed = await prisma.labOrder.findFirst({
      where: { id: order.id },
      include: {
        items: {
          include: { diagnosticService: { include: { analytes: true } }, results: true },
        },
      },
    });

    const tenant = await getDefaultTenant();
    const policyItems: ReleasePolicyItem[] = (refreshed?.items ?? order.items).map((it) => {
        const analytes = it.diagnosticService?.analytes ?? [];
        const received = it.results.map((r) => ({
          code: r.code,
          flag: r.flag,
        }));
        const autoPublishEffective = analytes.every((a) =>
          effectiveAutoPublish({
            analyteAutoPublish: a.autoPublish,
            serviceAutoPublish: it.diagnosticService?.autoPublish,
            tenantDefault: tenant.labAutoPublishDefault,
          }),
        );
        return {
          requiredCodes: analytes.map((a) => a.code),
          received,
          autoPublishEffective,
        };
    });
    const decision = decideRelease({
      orderStatus: refreshed?.status ?? order.status,
      unpaidBlocked: false,
      matchMethod: "PATIENT_REF",
      items: policyItems,
    });
    if (
      decision.publish &&
      refreshed &&
      !labPublishDenied(refreshed.status, Boolean(refreshed.resultJson))
    ) {
      await publishLabOrder(order.id, {
        actorUserId: raw.enteredByUserId,
        autoSource: "system",
        reasonsChecked: decision.reasons,
        skipPortalSideEffects: true,
      });
    }
  }

  await recordClinicAudit(
    { userId: null },
    "PatientRef",
    patientRefId,
    "lab_distributed",
    { organizationId },
  );
}

export async function resolveConflict(
  rawId: string,
  organizationId: string,
  choice: "keep_existing" | "take_raw",
  actorUserId: string | null,
  reason?: string | null,
): Promise<void> {
  const raw = await prisma.labRawResult.findFirst({ where: { id: rawId, organizationId } });
  if (!raw || raw.distState !== "CONFLICT" || !raw.conflictLabResultId) return;
  if (choice === "keep_existing") {
    await prisma.labRawResult.update({
      where: { id: rawId },
      data: { distState: "CLOSED", closeReason: "conflict_keep_existing", closedByUserId: actorUserId },
    });
    return;
  }
  if (!reason || reason.trim().length < 3) {
    throw new Error("reason required (min 3 characters) for take_raw");
  }
  const existing = await prisma.labResult.findFirst({ where: { id: raw.conflictLabResultId } });
  if (!existing || !raw.valueNorm) return;
  await prisma.$transaction([
    prisma.labResult.update({
      where: { id: existing.id },
      data: { value: raw.valueNorm, valueRaw: raw.valueRaw, rawResultId: raw.id },
    }),
    prisma.labRawResult.update({
      where: { id: rawId },
      data: {
        distState: "DISTRIBUTED",
        labResultId: existing.id,
        distributedAt: new Date(),
        editReason: reason.trim(),
        editedByUserId: actorUserId,
      },
    }),
  ]);
  await recordClinicAudit(
    { userId: actorUserId },
    "LabRawResult",
    rawId,
    "conflict_take_raw",
    { labResultId: existing.id, reason: reason.trim() },
  );
}

export async function reconcileDistribution(organizationId: string): Promise<{
  jobs: number;
  bufferRows: number;
  fulfillTried: number;
}> {
  const jobs = await prisma.labDistributionJob.findMany({
    where: {
      organizationId,
      status: { in: ["PENDING", "FAILED"] },
      runAfter: { lte: new Date() },
    },
    take: 200,
  });
  let processed = 0;
  for (const job of jobs) {
    try {
      await prisma.labDistributionJob.update({
        where: { id: job.id },
        data: { status: "RUNNING", attempts: { increment: 1 } },
      });
      if (job.patientRefId) {
        await distributeForPatient(organizationId, job.patientRefId);
      }
      await prisma.labDistributionJob.update({
        where: { id: job.id },
        data: { status: "DONE", lastError: null },
      });
      processed += 1;
    } catch (err) {
      await prisma.labDistributionJob.update({
        where: { id: job.id },
        data: {
          status: "FAILED",
          lastError: err instanceof Error ? err.message : String(err),
          runAfter: new Date(Date.now() + 60_000),
        },
      });
    }
  }

  const bufferRows = await prisma.labRawResult.findMany({
    where: {
      organizationId,
      supersededAt: null,
      distState: { in: ["PENDING", "WAITING_PAYMENT"] },
      patientRefId: { not: null },
    },
    select: { patientRefId: true },
    distinct: ["patientRefId"],
  });
  for (const row of bufferRows) {
    if (row.patientRefId) await distributeForPatient(organizationId, row.patientRefId);
  }

  const unreleasedPatients = await prisma.labDeviceResult.findMany({
    where: { organizationId, release: "UNRELEASED" },
    select: { patientRefId: true },
    distinct: ["patientRefId"],
  });
  let fulfillTried = 0;
  for (const row of unreleasedPatients) {
    const orders = await prisma.labOrder.findMany({
      where: {
        organizationId,
        patientRefId: row.patientRefId,
        status: "ORDERED",
        settledAt: { not: null },
      },
      select: { id: true },
    });
    for (const o of orders) {
      const ok = await fulfillOrderFromStorage(o.id);
      if (ok) fulfillTried += 1;
      await enqueueDistribution(organizationId, { patientRefId: row.patientRefId, reason: "reconcile" });
    }
  }

  return { jobs: processed, bufferRows: bufferRows.length, fulfillTried };
}

export async function processDueDistributionJobs(organizationId: string): Promise<void> {
  const jobs = await prisma.labDistributionJob.findMany({
    where: { organizationId, status: "PENDING", runAfter: { lte: new Date() } },
    take: 20,
  });
  for (const job of jobs) {
    if (job.patientRefId) {
      await distributeForPatient(organizationId, job.patientRefId);
    }
    await prisma.labDistributionJob.update({
      where: { id: job.id },
      data: { status: "DONE" },
    });
  }
}

export async function hookLabOrderPaid(organizationId: string, patientRefId: string): Promise<void> {
  await enqueueDistribution(organizationId, { patientRefId, reason: "paid" });
  await distributeForPatient(organizationId, patientRefId);
}