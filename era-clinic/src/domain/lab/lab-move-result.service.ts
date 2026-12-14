import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { normalizePatientRefLookup, isClinicPatientRefCode } from "@/domain/patient/patient-ref-code";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { distributeForPatient } from "@/domain/lab/lab-distributor.service";
import { sampleGroupKey } from "@/domain/lis/lis-device-type";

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

  const group = sampleGroupKey(prev.sampleKey);
  const rows = group
    ? await prisma.labRawResult.findMany({
        where: {
          organizationId: params.organizationId,
          supersededAt: null,
          distState: { not: "RECALLED" },
          ...(prev.patientRefId ? { patientRefId: prev.patientRefId } : { id: prev.id }),
          OR: [{ sampleKey: group }, { sampleKey: { startsWith: `${group}|relink:` } }],
        },
      })
    : [prev];
  const todo = (rows.length ? rows : [prev]).filter((r) => r.patientRefId !== patient.id);
  if (todo.length === 0) {
    return { recalledId: prev.id, createdId: prev.id, movedCount: 0, duplicate: true };
  }

  const now = new Date();
  for (const row of todo) {
    if (row.labResultId) {
      await prisma.labResult.update({
        where: { id: row.labResultId },
        data: {
          recalledAt: now,
          recallReason: params.reason,
          recalledByUserId: params.actorUserId,
        },
      });
    }
    await prisma.labRawResult.update({
      where: { id: row.id },
      data: {
        patientIdRaw: ref,
        patientRefId: patient.id,
        sampleKey: group || row.sampleKey,
        labOrderIdHint: params.labOrderId ?? null,
        labResultId: null,
        distState: "PENDING",
        distReason: null,
        editReason: params.reason,
        editedByUserId: params.actorUserId,
        editedAt: now,
      },
    });
  }
  await recordClinicAudit({ userId: params.actorUserId }, "LabRawResult", prev.id, "sample_moved", {
    sampleKey: group || null,
    rawResultIds: todo.map((r) => r.id),
    fromPatientRefId: prev.patientRefId,
    toPatientRef: ref,
    reason: params.reason,
  });
  await distributeForPatient(params.organizationId, patient.id);
  return {
    recalledId: prev.id,
    createdId: prev.id,
    movedCount: todo.length,
    duplicate: false,
  };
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
  const group = sampleGroupKey(prev.sampleKey);
  const rows = group
    ? await prisma.labRawResult.findMany({
        where: {
          organizationId: params.organizationId,
          supersededAt: null,
          ...(prev.patientRefId ? { patientRefId: prev.patientRefId } : { id: prev.id }),
          OR: [{ sampleKey: group }, { sampleKey: { startsWith: `${group}|relink:` } }],
        },
      })
    : [prev];
  const todo = (rows.length ? rows : [prev]).filter((r) => r.distState !== "UNMATCHED");
  const now = new Date();
  for (const row of todo) {
    if (row.labResultId) {
      await prisma.labResult.update({
        where: { id: row.labResultId },
        data: {
          recalledAt: now,
          recallReason: params.reason,
          recalledByUserId: params.actorUserId,
        },
      });
    }
    await prisma.labRawResult.update({
      where: { id: row.id },
      data: {
        sampleKey: group || row.sampleKey,
        distState: "UNMATCHED",
        distReason: "wrong_sample",
        editReason: params.reason,
        editedByUserId: params.actorUserId,
        editedAt: now,
        closeReason: `wrong_sample: ${params.reason}`,
        closedByUserId: params.actorUserId,
        labResultId: null,
      },
    });
  }
  await recordClinicAudit({ userId: params.actorUserId }, "LabRawResult", prev.id, "sample_to_unmatched", {
    sampleKey: group || null,
    rawResultIds: todo.map((r) => r.id),
    reason: params.reason,
    code: "wrong_sample",
  });
  return { id: prev.id, distState: "UNMATCHED" as const, movedCount: todo.length };
}

export function moveIdempotency(rawId: string, ref: string, reason: string): string {
  return createHash("sha256").update(`${rawId}|${ref}|${reason}`).digest("hex").slice(0, 32);
}
