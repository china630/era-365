import type { LisResultSetRequest } from "@era/contracts";
import { prisma } from "@/lib/prisma";
import { runWithSatelliteTenant } from "@era/satellite-kit";
import {
  storeDeviceLines,
  claimUnreleasedForItems,
  buildDeviceResultDedupeKey,
  type StoreDeviceLineInput,
} from "@/domain/lab/lab-device-results.service";
import {
  decideRelease,
  effectiveAutoPublish,
  type LisMatchMethod,
  type ReleasePolicyItem,
} from "@/domain/lab/lab-release-policy";
import { labAwaitingPaymentDenied } from "@/domain/lab/lab-order-pay-gate";
import {
  publishLabOrder,
  writeLabResultsForOrder,
  type ResultLineInput,
} from "@/domain/lab/lab-order-write.service";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { getDefaultTenant } from "@/domain/settings/settings.service";

export type DeviceResultsIngestOutcome = {
  appliedCodes: string[];
  storedCodes: string[];
  unrecognizedCodes: string[];
  publish: { done: boolean; reasons: string[] };
  orderStatus?: string | null;
  hasCritical?: boolean;
};

type ResolvedLine = {
  deviceCode: string;
  analyteCode: string | null;
  value: string;
  unit?: string;
  refMin?: string;
  refMax?: string;
  flag?: ResultLineInput["flag"];
  deviceFlags: string[];
  recognition: "RECOGNIZED" | "UNRECOGNIZED";
};

async function resolveCodeMaps(
  organizationId: string,
  deviceId: string,
): Promise<Map<string, { analyteCode: string; unitFactor: number | null; unitOffset: number | null }>> {
  const maps = await prisma.lisCodeMap.findMany({
    where: { organizationId, deviceId },
  });
  const out = new Map<string, { analyteCode: string; unitFactor: number | null; unitOffset: number | null }>();
  for (const m of maps) {
    out.set(m.deviceCode, {
      analyteCode: m.analyteCode,
      unitFactor: m.unitFactor != null ? Number(m.unitFactor) : null,
      unitOffset: m.unitOffset != null ? Number(m.unitOffset) : null,
    });
  }
  return out;
}

function applyUnitConversion(
  value: string,
  factor: number | null,
  offset: number | null,
): string {
  const n = Number(value);
  if (!Number.isFinite(n) || factor == null) return value;
  const off = offset ?? 0;
  return String(n * factor + off);
}

export async function resolveIngestDeviceLines(
  organizationId: string,
  deviceId: string,
  body: LisResultSetRequest,
): Promise<ResolvedLine[]> {
  const codeMap = await resolveCodeMaps(organizationId, deviceId);
  const catalogCodes = new Set(
    (
      await prisma.diagnosticAnalyte.findMany({
        where: { organizationId },
        select: { code: true },
        distinct: ["code"],
      })
    ).map((r) => r.code),
  );

  return body.lines.map((line) => {
    const mapped = codeMap.get(line.deviceCode);
    let analyteCode = line.analyteCode ?? mapped?.analyteCode ?? null;
    let value = line.value;
    // Connector may send unitConverted:true when the device driver already applied factor/offset.
    if (mapped && !line.analyteCode && !line.unitConverted) {
      value = applyUnitConversion(value, mapped.unitFactor, mapped.unitOffset);
    }
  if (!analyteCode) {
      const guess = line.deviceCode;
      if (catalogCodes.has(guess)) analyteCode = guess;
    }
    const recognition =
      analyteCode && catalogCodes.has(analyteCode) ? ("RECOGNIZED" as const) : ("UNRECOGNIZED" as const);
    const flag =
      line.flag === "HIGH" || line.flag === "LOW" || line.flag === "CRITICAL" || line.flag === "NORMAL"
        ? line.flag
        : undefined;
    return {
      deviceCode: line.deviceCode,
      analyteCode: recognition === "RECOGNIZED" ? analyteCode : null,
      value,
      unit: line.unit,
      refMin: line.refMin,
      refMax: line.refMax,
      flag,
      deviceFlags: line.deviceFlags ?? [],
      recognition,
    };
  });
}

function toResultLines(resolved: ResolvedLine[]): ResultLineInput[] {
  return resolved
    .filter((r) => r.analyteCode)
    .map((r) => ({
      code: r.analyteCode!,
      value: r.value,
      unit: r.unit,
      refMin: r.refMin,
      refMax: r.refMax,
      flag: r.flag,
    }));
}

export async function ingestDeviceLines(params: {
  organizationId: string;
  connectorId?: string | null;
  body: LisResultSetRequest & { labOrderId?: string; deviceAlarms?: string[] };
  labOrderId?: string | null;
  patientRefId: string;
  visitId?: string | null;
  clinicalEpisodeId?: string | null;
  sourceLabOrderId?: string | null;
  sourceSpecimenId?: string | null;
  lisResultSetId?: string | null;
  matchMethod?: LisMatchMethod;
  approvalUserId?: string | null;
  deviceName?: string | null;
}): Promise<DeviceResultsIngestOutcome> {
  const resolved = await resolveIngestDeviceLines(params.organizationId, params.body.deviceId, params.body);
  const observedAt = params.body.observedAt ? new Date(params.body.observedAt) : new Date(params.body.receivedAt);

  const storeInputs: StoreDeviceLineInput[] = resolved.map((r) => ({
    organizationId: params.organizationId,
    patientRefId: params.patientRefId,
    visitId: params.visitId,
    clinicalEpisodeId: params.clinicalEpisodeId,
    sourceLabOrderId: params.sourceLabOrderId,
    sourceSpecimenId: params.sourceSpecimenId,
    lisResultSetId: params.lisResultSetId,
    lisDeviceId: params.body.deviceId,
    deviceName: params.deviceName,
    connectorId: params.connectorId,
    deviceCode: r.deviceCode,
    analyteCode: r.analyteCode,
    recognition: r.recognition,
    value: r.value,
    unit: r.unit,
    refMin: r.refMin,
    refMax: r.refMax,
    flag: r.flag,
    deviceFlags: r.deviceFlags,
    observedAt,
    idempotencyKey: params.body.idempotencyKey,
  }));

  await storeDeviceLines(storeInputs);

  const storedCodes = resolved.filter((r) => r.recognition === "RECOGNIZED").map((r) => r.analyteCode!).filter(Boolean);
  const unrecognizedCodes = resolved.filter((r) => r.recognition === "UNRECOGNIZED").map((r) => r.deviceCode);

  const targetOrderId = params.labOrderId ?? params.body.labOrderId ?? null;
  let appliedCodes: string[] = [];
  let orderStatus: string | null = null;
  let hasCritical = false;
  const publishReasons: string[] = [];
  let autoPublished = false;

  if (targetOrderId) {
    const order = await prisma.labOrder.findFirst({
      where: { id: targetOrderId, organizationId: params.organizationId },
      include: {
        items: {
          include: {
            diagnosticService: {
              include: { analytes: true },
            },
          },
          orderBy: { sortOrder: "asc" },
        },
        patientRef: { select: { sex: true } },
      },
    });

    if (order && order.status !== "CANCELLED" && !labAwaitingPaymentDenied(order)) {
      const lines = toResultLines(resolved);
      const writeResult = await runWithSatelliteTenant(
        { organizationId: params.organizationId },
        async () =>
          writeLabResultsForOrder(order.id, lines, {
            entrySource: "LIS",
            lisDeviceId: params.body.deviceId,
            lisResultSetId: params.lisResultSetId ?? undefined,
            enteredByUserId: params.approvalUserId,
            strictAnalyteMatch: true,
          }),
      );

      if (writeResult) {
        appliedCodes = writeResult.savedCodes;
        orderStatus = writeResult.order.status;
        hasCritical = writeResult.hasCritical;

        const storageRows = await prisma.labDeviceResult.findMany({
          where: {
            organizationId: params.organizationId,
            dedupeKey: {
              in: resolved.map((r) =>
                buildDeviceResultDedupeKey(
                  params.organizationId,
                  params.body.idempotencyKey,
                  r.deviceCode,
                ),
              ),
            },
            release: "UNRELEASED",
          },
        });

        const claims: { storageId: string; labOrderItemId: string }[] = [];
        for (const row of storageRows) {
          if (!row.analyteCode) continue;
          const item = order.items.find((it) =>
            it.diagnosticService?.analytes.some((a) => a.code === row.analyteCode),
          );
          if (item && writeResult.savedCodes.includes(row.analyteCode)) {
            claims.push({ storageId: row.id, labOrderItemId: item.id });
          }
        }
        await claimUnreleasedForItems(claims, params.organizationId);

        const tenant = await getDefaultTenant();
        const policyItems: ReleasePolicyItem[] = order.items.map((item) => {
          const analytes = item.diagnosticService?.analytes ?? [];
          const received = writeResult.enrichedLines
            .filter((l) => analytes.some((a) => a.code === l.code))
            .map((l) => ({
              code: l.code,
              flag: (l.flag ?? "NORMAL") as "NORMAL" | "HIGH" | "LOW" | "CRITICAL",
              deviceFlags: resolved.find((r) => r.analyteCode === l.code)?.deviceFlags,
            }));
          const autoPublishEffective = analytes.every((a) =>
            effectiveAutoPublish({
              analyteAutoPublish: a.autoPublish,
              serviceAutoPublish: item.diagnosticService?.autoPublish,
              tenantDefault: tenant.labAutoPublishDefault,
            }),
          );
          return {
            requiredCodes: analytes.map((a) => a.code),
            received,
            autoPublishEffective,
          };
        });

        const matchMethod: LisMatchMethod = params.matchMethod ?? "BARCODE";
        const decision = decideRelease({
          orderStatus: writeResult.order.status,
          unpaidBlocked: false,
          matchMethod,
          items: policyItems,
          deviceAlarms: params.body.deviceAlarms,
          rerunDiffers: false,
        });

        publishReasons.push(...decision.reasons);

        if (decision.publish) {
          autoPublished = true;
          await publishLabOrder(order.id, {
            actorUserId: params.approvalUserId,
            autoSource: "system",
            reasonsChecked: decision.reasons,
            skipPortalSideEffects: true,
          });
          orderStatus = "PUBLISHED";
          await recordClinicAudit(
            { userId: params.approvalUserId },
            "LabOrder",
            order.id,
            "lab_auto_published",
            {
              reasonsChecked: decision.reasons,
              actor: params.approvalUserId ? "connector" : "system",
              source: "lis_device_ingest",
            },
          );
        }
      }
    }
  }

  return {
    appliedCodes,
    storedCodes,
    unrecognizedCodes,
    publish: { done: autoPublished, reasons: publishReasons },
    orderStatus,
    hasCritical,
  };
}