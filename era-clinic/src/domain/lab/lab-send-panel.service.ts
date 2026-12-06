import { HttpException } from "@nestjs/common";
import type { LisPanelSendRequest } from "@era/contracts";
import { prisma } from "@/lib/prisma";
import { labAwaitingPaymentDenied } from "@/domain/lab/lab-order-pay-gate";
import { applyRawToItem, syncOrderStatusAfterResults, type LabApplyTx } from "@/domain/lab/lab-apply-raw.service";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { normalizePatientRefLookup } from "@/domain/patient/patient-ref-code";

export const LIS_PANEL_SENT_ACTION = "lis_panel_sent";

const SENDABLE_RAW_STATES = new Set(["AWAITING_SEND", "PENDING", "AMBIGUOUS"]);

export type PanelSendResult = {
  sent: Array<{ labOrderItemId: string; codes: string[] }>;
  alreadySent: Array<{ labOrderItemId: string; codes: string[] }>;
  rejected: Array<{ rawResultId: string; code: string; reason: string }>;
};

type StoredSendOutcome = PanelSendResult & { idempotencyKey: string };

export async function findPanelSendIdempotency(
  patientRefId: string,
  idempotencyKey: string,
): Promise<PanelSendResult | null> {
  const hit = await prisma.satelliteAuditLog.findFirst({
    where: {
      entityType: "PatientRef",
      entityId: patientRefId,
      action: LIS_PANEL_SENT_ACTION,
      changesJson: { contains: JSON.stringify(idempotencyKey) },
    },
    select: { changesJson: true },
    orderBy: { createdAt: "desc" },
  });
  if (!hit) return null;
  try {
    const parsed = JSON.parse(hit.changesJson) as StoredSendOutcome;
    if (parsed.idempotencyKey !== idempotencyKey) return null;
    return {
      sent: parsed.sent ?? [],
      alreadySent: parsed.alreadySent ?? [],
      rejected: parsed.rejected ?? [],
    };
  } catch {
    return null;
  }
}

function mergeCodes(
  bucket: Array<{ labOrderItemId: string; codes: string[] }>,
  itemId: string,
  code: string,
) {
  const row = bucket.find((b) => b.labOrderItemId === itemId);
  if (row) {
    if (!row.codes.includes(code)) row.codes.push(code);
  } else {
    bucket.push({ labOrderItemId: itemId, codes: [code] });
  }
}

export async function sendPatientPanelResults(params: {
  organizationId: string;
  patientRefId: string;
  idempotencyKey: string;
  allowPartial: boolean;
  items: Array<{ labOrderItemId: string; rawResultIds: string[] }>;
  actorUserId: string | null;
}): Promise<PanelSendResult> {
  const prior = await findPanelSendIdempotency(params.patientRefId, params.idempotencyKey);
  if (prior) return prior;

  const sent: PanelSendResult["sent"] = [];
  const alreadySent: PanelSendResult["alreadySent"] = [];
  const rejected: PanelSendResult["rejected"] = [];
  const touchedOrders = new Set<string>();

  for (const batch of params.items) {
    const item = await prisma.labOrderItem.findFirst({
      where: {
        id: batch.labOrderItemId,
        organizationId: params.organizationId,
        labOrder: { patientRefId: params.patientRefId, status: { notIn: ["CANCELLED", "COMPLETED"] } },
      },
      include: {
        results: true,
        diagnosticService: { include: { analytes: true } },
        labOrder: true,
      },
    });
    if (!item) {
      for (const rawId of batch.rawResultIds) {
        rejected.push({ rawResultId: rawId, code: "", reason: "ITEM_NOT_FOUND" });
      }
      continue;
    }

    const unpaid = labAwaitingPaymentDenied(item.labOrder);
    if (unpaid) {
      for (const rawId of batch.rawResultIds) {
        rejected.push({ rawResultId: rawId, code: "", reason: unpaid.code ?? "AWAITING_PAYMENT" });
      }
      continue;
    }

    const allowedAnalytes = new Set(
      (item.diagnosticService?.analytes ?? []).map((a) => a.code.toUpperCase()),
    );

    const rawRows = await prisma.labRawResult.findMany({
      where: {
        id: { in: batch.rawResultIds },
        organizationId: params.organizationId,
        patientRefId: params.patientRefId,
        supersededAt: null,
      },
    });
    const rawById = new Map(rawRows.map((r) => [r.id, r]));

    const toApply: Array<{ rawId: string; code: string }> = [];

    for (const rawId of batch.rawResultIds) {
      const raw = rawById.get(rawId);
      if (!raw) {
        rejected.push({ rawResultId: rawId, code: "", reason: "RAW_NOT_FOUND" });
        continue;
      }
      const code = (raw.analyteCode ?? "").trim();
      if (!code || !allowedAnalytes.has(code.toUpperCase())) {
        rejected.push({ rawResultId: rawId, code: code || raw.deviceCode, reason: "ANALYTE_NOT_IN_PANEL" });
        continue;
      }
      if (!SENDABLE_RAW_STATES.has(raw.distState)) {
        if (raw.distState === "DISTRIBUTED" && raw.labResultId) {
          const onItem = item.results.some((r) => r.id === raw.labResultId);
          if (onItem) {
            mergeCodes(alreadySent, item.id, code);
            continue;
          }
        }
        rejected.push({ rawResultId: rawId, code, reason: `INVALID_STATE_${raw.distState}` });
        continue;
      }
      toApply.push({ rawId, code });
    }

    if (!params.allowPartial && toApply.length > 0 && allowedAnalytes.size > 0) {
      const afterSend = new Set(item.results.map((r) => r.code.toUpperCase()));
      for (const row of toApply) afterSend.add(row.code.toUpperCase());
      const missing = [...allowedAnalytes].filter((c) => !afterSend.has(c));
      if (missing.length > 0) {
        throw Object.assign(new Error("Partial panel requires confirmation"), {
          status: 409,
          code: "PARTIAL_REQUIRES_CONFIRM",
          missing,
        });
      }
    }

    for (const row of toApply) {
      const raw = rawById.get(row.rawId)!;
      try {
        const valueNorm = raw.valueNorm ?? raw.valueRaw;
        const outcome = await prisma.$transaction(async (tx) =>
          applyRawToItem(tx as LabApplyTx, {
            organizationId: params.organizationId,
            raw: {
              id: raw.id,
              valueNorm,
              valueRaw: raw.valueRaw,
              unitRaw: raw.unitRaw,
              source: raw.source,
              lisDeviceId: raw.lisDeviceId,
              enteredByUserId: raw.enteredByUserId,
              observedAt: raw.observedAt,
            },
            labOrderItemId: item.id,
            analyteCode: row.code,
          }),
        );
        touchedOrders.add(item.labOrderId);
        if (outcome.outcome === "conflict") {
          rejected.push({ rawResultId: row.rawId, code: row.code, reason: "RESULT_CONFLICT" });
          continue;
        }
        if (outcome.outcome === "created") {
          mergeCodes(sent, item.id, row.code);
        } else {
          mergeCodes(alreadySent, item.id, row.code);
        }
      } catch (err) {
        throw err;
      }
    }
  }

  for (const orderId of touchedOrders) {
    await syncOrderStatusAfterResults(orderId);
  }

  const result: PanelSendResult = { sent, alreadySent, rejected };
  await recordClinicAudit(
    { userId: params.actorUserId },
    "PatientRef",
    params.patientRefId,
    LIS_PANEL_SENT_ACTION,
    {
      idempotencyKey: params.idempotencyKey,
      partial: params.allowPartial,
      ...result,
    },
  );

  return result;
}

export async function sendLabPanelsForPatient(params: {
  organizationId: string;
  ref: string;
  body: LisPanelSendRequest;
  actorUserId: string | null;
}): Promise<PanelSendResult> {
  const refCode = normalizePatientRefLookup(params.ref);
  const patient = await prisma.patientRef.findFirst({
    where: { organizationId: params.organizationId, refCode },
    select: { id: true },
  });
  if (!patient) {
    throw new HttpException({ error: "Patient not found" }, 404);
  }
  try {
    return await sendPatientPanelResults({
      organizationId: params.organizationId,
      patientRefId: patient.id,
      idempotencyKey: params.body.idempotencyKey,
      allowPartial: params.body.allowPartial,
      items: params.body.items,
      actorUserId: params.actorUserId,
    });
  } catch (err) {
    const status = (err as { status?: number }).status;
    const code = (err as { code?: string }).code;
    const missing = (err as { missing?: string[] }).missing;
    if (status === 409 && code === "PARTIAL_REQUIRES_CONFIRM") {
      throw new HttpException({ error: "Partial panel requires confirmation", code, missing }, 409);
    }
    throw err;
  }
}