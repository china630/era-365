import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { normalizePatientRefLookup, isClinicPatientRefCode } from "@/domain/patient/patient-ref-code";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { distributeForPatient } from "@/domain/lab/lab-distributor.service";
import { buildRawResultDedupeKey } from "@/domain/lab/lab-raw-results.service";

export class LabMoveError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
  }
}

/** Recall the row on the wrong patient and copy it onto the right one. The old row is kept. */
export async function recallAndMoveRawResult(params: {
  organizationId: string;
  rawResultId: string;
  patientRefCode: string;
  labOrderId?: string | null;
  reason: string;
  actorUserId: string | null;
  idempotencyKey: string;
}) {
  const prev = await prisma.labRawResult.findFirst({
    where: { id: params.rawResultId, organizationId: params.organizationId },
  });
  if (!prev) throw new LabMoveError("not_found", 404);
  if (prev.distState === "RECALLED") throw new LabMoveError("already_recalled", 409);
  const ref = normalizePatientRefLookup(params.patientRefCode);
  if (!isClinicPatientRefCode(ref)) throw new LabMoveError("bad_id", 400);
  const patient = await prisma.patientRef.findFirst({
    where: { organizationId: params.organizationId, refCode: ref },
    select: { id: true, refCode: true },
  });
  if (!patient) throw new LabMoveError("patient_not_found", 404);

  const now = new Date();
  await prisma.labRawResult.update({
    where: { id: prev.id },
    data: {
      distState: "RECALLED",
      editReason: params.reason,
      editedByUserId: params.actorUserId,
      editedAt: now,
    },
  });
  if (prev.labResultId) {
    await prisma.labResult.update({
      where: { id: prev.labResultId },
      data: {
        recalledAt: now,
        recallReason: params.reason,
        recalledByUserId: params.actorUserId,
      },
    });
  }
  await recordClinicAudit({ userId: params.actorUserId }, "LabRawResult", prev.id, "result_recalled", {
    fromPatientRefId: prev.patientRefId,
    reason: params.reason,
  });

  const source = prev.source === "MANUAL" ? "MANUAL" : "INSTRUMENT";
  const dedupeKey = buildRawResultDedupeKey({
    organizationId: params.organizationId,
    source,
    deviceCode: prev.deviceCode,
    valueRaw: prev.valueRaw,
    observedAt: prev.observedAt,
    sampleKey: `${prev.sampleKey ?? ""}|relink:${prev.id}`,
    lisDeviceId: prev.lisDeviceId,
    connectorId: prev.connectorId,
    idempotencyKey: params.idempotencyKey,
  });
  const existing = await prisma.labRawResult.findUnique({ where: { dedupeKey } });
  if (existing) {
    return { recalledId: prev.id, createdId: existing.id, duplicate: true };
  }
  const created = await prisma.labRawResult.create({
    data: {
      organizationId: params.organizationId,
      source,
      enteredByUserId: params.actorUserId ?? prev.enteredByUserId,
      connectorId: prev.connectorId,
      lisDeviceId: prev.lisDeviceId,
      deviceName: prev.deviceName,
      vendor: prev.vendor,
      model: prev.model,
      firmware: prev.firmware,
      protocol: prev.protocol,
      patientIdRaw: ref,
      patientRefId: patient.id,
      sampleKey: `${prev.sampleKey ?? ""}|relink:${prev.id}`,
      labOrderIdHint: params.labOrderId ?? null,
      deviceCode: prev.deviceCode,
      deviceObxName: prev.deviceObxName,
      analyteCode: prev.analyteCode,
      valueRaw: prev.valueRaw,
      unitRaw: prev.unitRaw,
      refRaw: prev.refRaw,
      deviceFlagsJson: prev.deviceFlagsJson,
      observedAt: prev.observedAt,
      unitConverted: prev.unitConverted,
      distState: "PENDING",
      originRawResultId: prev.originRawResultId ?? prev.id,
      editReason: params.reason,
      dedupeKey,
    },
  });
  await recordClinicAudit({ userId: params.actorUserId }, "LabRawResult", created.id, "result_moved", {
    fromRawResultId: prev.id,
    toPatientRef: ref,
    reason: params.reason,
  });
  await distributeForPatient(params.organizationId, patient.id);
  return { recalledId: prev.id, createdId: created.id, duplicate: false };
}

/** Take a board value off the order and leave it as the wrong sample. The row is not deleted. */
export async function releaseRawResultToUnmatched(params: {
  organizationId: string;
  rawResultId: string;
  reason: string;
  actorUserId: string | null;
}) {
  const prev = await prisma.labRawResult.findFirst({
    where: { id: params.rawResultId, organizationId: params.organizationId },
  });
  if (!prev) throw new LabMoveError("not_found", 404);
  const now = new Date();
  await prisma.labRawResult.update({
    where: { id: prev.id },
    data: {
      distState: "UNMATCHED",
      distReason: "wrong_sample",
      editReason: params.reason,
      editedByUserId: params.actorUserId,
      editedAt: now,
      closeReason: `wrong_sample: ${params.reason}`,
      closedByUserId: params.actorUserId,
    },
  });
  if (prev.labResultId) {
    await prisma.labResult.update({
      where: { id: prev.labResultId },
      data: {
        recalledAt: now,
        recallReason: params.reason,
        recalledByUserId: params.actorUserId,
      },
    });
  }
  await recordClinicAudit({ userId: params.actorUserId }, "LabRawResult", prev.id, "result_to_unmatched", {
    reason: params.reason,
    code: "wrong_sample",
  });
  return { id: prev.id, distState: "UNMATCHED" as const };
}

export function moveIdempotency(rawId: string, ref: string, reason: string): string {
  return createHash("sha256").update(`${rawId}|${ref}|${reason}`).digest("hex").slice(0, 32);
}
