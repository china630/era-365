import { HttpException } from "@nestjs/common";
import { prisma } from "@/lib/prisma";
import { normalizePatientRefLookup } from "@/domain/patient/patient-ref-code";
import { appendRawResultVersion } from "@/domain/lab/lab-raw-results.service";
import { labResultsPreservePublication } from "@/lib/lab-order-status-gates";
import { recordClinicAudit } from "@/lib/satellite-audit";
import type { LisPanelCorrectRequest } from "@era/contracts";

export async function correctLabResultForPatient(params: {
  organizationId: string;
  ref: string;
  body: LisPanelCorrectRequest;
  actorUserId: string;
}): Promise<{ ok: true; labResultId: string; rawResultId: string }> {
  const refCode = normalizePatientRefLookup(params.ref);
  const patient = await prisma.patientRef.findFirst({
    where: { organizationId: params.organizationId, refCode },
    select: { id: true },
  });
  if (!patient) throw new HttpException({ error: "Patient not found" }, 404);

  const raw = await prisma.labRawResult.findFirst({
    where: { id: params.body.rawResultId, organizationId: params.organizationId },
  });
  const labResult = await prisma.labResult.findFirst({
    where: { id: params.body.labResultId, organizationId: params.organizationId },
    include: { labOrderItem: { include: { labOrder: true } } },
  });
  if (!raw || !labResult || raw.patientRefId !== patient.id) {
    throw new HttpException({ error: "Not found" }, 404);
  }
  if (labResult.id !== raw.conflictLabResultId && raw.distState !== "CONFLICT") {
    throw new HttpException({ error: "Raw row is not a correction candidate" }, 400);
  }

  const order = labResult.labOrderItem.labOrder;
  const oldValue = labResult.value;
  const code = labResult.code;

  const amended = await appendRawResultVersion({
    organizationId: params.organizationId,
    patientRefId: patient.id,
    labOrderIdHint: order.id,
    deviceCode: raw.deviceCode,
    analyteCode: code,
    valueRaw: raw.valueRaw,
    unitRaw: raw.unitRaw,
    editedByUserId: params.actorUserId,
    editReason: params.body.reason,
    lisDeviceId: raw.lisDeviceId,
    deviceName: raw.deviceName,
    observedAt: raw.observedAt,
    idempotencyKey: params.body.idempotencyKey,
  });

  const newRaw = await prisma.labRawResult.findFirst({ where: { id: amended.id } });

  await prisma.$transaction([
    prisma.labResult.update({
      where: { id: labResult.id },
      data: {
        value: newRaw?.valueNorm ?? raw.valueNorm ?? raw.valueRaw,
        valueRaw: raw.valueRaw,
        rawResultId: amended.id,
      },
    }),
    prisma.labRawResult.update({
      where: { id: raw.id },
      data: {
        distState: "DISTRIBUTED",
        labResultId: labResult.id,
        distributedAt: new Date(),
        editReason: params.body.reason,
        editedByUserId: params.actorUserId,
      },
    }),
  ]);

  const afterPublication = labResultsPreservePublication(order.status);
  await recordClinicAudit(
    { userId: params.actorUserId },
    "LabResult",
    labResult.id,
    "lab_result_corrected",
    {
      old: oldValue,
      new: newRaw?.valueNorm ?? raw.valueNorm ?? raw.valueRaw,
      reason: params.body.reason,
      rawResultId: amended.id,
      correctedAfterPublication: afterPublication,
      idempotencyKey: params.body.idempotencyKey,
    },
  );

  return { ok: true, labResultId: labResult.id, rawResultId: amended.id };
}