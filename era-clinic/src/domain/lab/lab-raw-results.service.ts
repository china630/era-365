import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isClinicPatientRefCode, legacyRefCodeToExternalRef } from "@/domain/patient/patient-ref-code";
import { normalizeBarcodeCandidate, isValidSpecimenBarcode } from "@/domain/lis/luhn";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { enqueueDistribution as enqueueDistributionJob } from "@/domain/lab/lab-distribution-enqueue.service";
import { deviceObservedAtRawFrame } from "@/domain/lab/lab-instrument-clock";
import { processDueDistributionJobs, distributeForPatient } from "@/domain/lab/lab-distributor.service";
import { writeLabResultsForOrder } from "@/domain/lab/lab-order-write.service";
import type { ResultLineInput } from "@/lib/lab-result-flags";

export type RawResultSource = "INSTRUMENT" | "MANUAL";

export type StoreRawResultLineInput = {
  organizationId: string;
  source: RawResultSource;
  enteredByUserId?: string | null;
  connectorId?: string | null;
  lisDeviceId?: string | null;
  deviceName?: string | null;
  vendor?: string | null;
  model?: string | null;
  firmware?: string | null;
  protocol?: string | null;
  patientIdRaw?: string | null;
  sampleKey?: string | null;
  labOrderIdHint?: string | null;
  deviceCode: string;
  deviceObxName?: string | null;
  /** Optional ERA analyte when caller already knows the map (e.g. MANUAL board edit). */
  analyteCode?: string | null;
  valueRaw: string;
  unitRaw?: string | null;
  refRaw?: string | null;
  deviceFlags?: string[];
  observedAt: Date;
  /**
   * Analyzer clock when it was more than a day away from connector receipt.
   * Stored in rawFrame; observedAt is then the connector receipt time.
   */
  deviceObservedAt?: string | null;
  unitConverted?: boolean;
  /** Manual/staff idempotency token */
  idempotencyKey?: string | null;
  lisResultSetId?: string | null;
  /** When caller already resolved the patient, skip lookup. */
  patientRefId?: string | null;
};

/** Device-based key plus the legacy connector-based key used before lisDeviceId was stored. */
export function rawResultDedupeKeyVariants(line: StoreRawResultLineInput): string[] {
  const primary = buildRawResultDedupeKey(line);
  const keys = [primary];
  if (line.lisDeviceId && line.connectorId) {
    const legacy = buildRawResultDedupeKey({ ...line, lisDeviceId: null });
    if (legacy !== primary) keys.push(legacy);
  }
  return keys;
}

/** A resend that still has no lisDeviceId must match the row backfill rewrote onto the device key. */
function backfilledSiblingWhere(line: StoreRawResultLineInput): Prisma.LabRawResultWhereInput | null {
  if (line.lisDeviceId || !line.connectorId || line.source === "MANUAL") return null;
  return {
    organizationId: line.organizationId,
    connectorId: line.connectorId,
    source: line.source,
    sampleKey: line.sampleKey ?? null,
    deviceCode: line.deviceCode,
    valueRaw: line.valueRaw,
    observedAt: line.observedAt,
    lisDeviceId: { not: null },
    supersededAt: null,
  };
}

export function buildRawResultDedupeKey(line: StoreRawResultLineInput): string {
  if (line.idempotencyKey && line.source === "MANUAL") {
    const raw = `${line.organizationId}|manual|${line.idempotencyKey}|${line.deviceCode}`;
    return createHash("sha256").update(raw).digest("hex");
  }
  const deviceKey = line.lisDeviceId ?? line.connectorId ?? "none";
  const observedIso = line.observedAt.toISOString();
  const raw = [
    line.organizationId,
    line.source,
    deviceKey,
    line.sampleKey ?? "",
    line.deviceCode,
    observedIso,
    line.valueRaw,
  ].join("|");
  return createHash("sha256").update(raw).digest("hex");
}

async function resolvePatientRefId(
  organizationId: string,
  patientIdRaw: string | null | undefined,
  labOrderIdHint: string | null | undefined,
  sampleKey: string | null | undefined,
): Promise<string | null> {
  const raw = (patientIdRaw ?? "").trim();
  if (labOrderIdHint) {
    const order = await prisma.labOrder.findFirst({
      where: { id: labOrderIdHint, organizationId },
      select: { patientRefId: true },
    });
    if (order) return order.patientRefId;
  }

  if (raw) {
    if (isClinicPatientRefCode(raw)) {
      const hit = await prisma.patientRef.findFirst({
        where: { organizationId, refCode: raw.toUpperCase() },
        select: { id: true },
      });
      if (hit) return hit.id;
    }
    const legacy = legacyRefCodeToExternalRef(raw);
    if (legacy) {
      const hit = await prisma.patientRef.findFirst({
        where: { organizationId, refCode: legacy },
        select: { id: true },
      });
      if (hit) return hit.id;
    }
    const digits = raw.replace(/\D/g, "");
    if (digits.length === 6) {
      const refCode = `P-${digits}`;
      const hit = await prisma.patientRef.findFirst({
        where: { organizationId, refCode },
        select: { id: true },
      });
      if (hit) return hit.id;
    }
    const hit = await prisma.patientRef.findFirst({
      where: { organizationId, refCode: raw },
      select: { id: true },
    });
    if (hit) return hit.id;
  }

  const barcode = normalizeBarcodeCandidate(sampleKey ?? undefined, sampleKey ?? undefined);
  if (barcode && isValidSpecimenBarcode(barcode)) {
    const specimen = await prisma.labSpecimen.findFirst({
      where: { organizationId, barcode },
      include: { labOrder: { select: { patientRefId: true } } },
    });
    if (specimen?.labOrder) return specimen.labOrder.patientRefId;
  }

  return null;
}

export async function storeRawResults(
  lines: StoreRawResultLineInput[],
): Promise<{ accepted: number; duplicates: number; ids: string[] }> {
  if (lines.length === 0) return { accepted: 0, duplicates: 0, ids: [] };
  const organizationId = lines[0]!.organizationId;
  const rows: Prisma.LabRawResultCreateManyInput[] = [];
  const patientIds = new Set<string>();
  let skippedAsDuplicate = 0;

  for (const line of lines) {
    const patientRefId =
      line.patientRefId ??
      (await resolvePatientRefId(
        organizationId,
        line.patientIdRaw,
        line.labOrderIdHint,
        line.sampleKey,
      ));
    const variants = rawResultDedupeKeyVariants(line);
    const siblingWhere = backfilledSiblingWhere(line);
    const already = await prisma.labRawResult.findMany({
      where: siblingWhere
        ? { OR: [{ dedupeKey: { in: variants } }, siblingWhere] }
        : { dedupeKey: { in: variants } },
      select: { id: true, dedupeKey: true },
    });
    const keyHit = already.some((row) => variants.includes(row.dedupeKey));
    const siblingHit = Boolean(siblingWhere) && already.some((row) => !variants.includes(row.dedupeKey));
    if (keyHit || siblingHit) {
      skippedAsDuplicate += 1;
      continue;
    }
    if (patientRefId) patientIds.add(patientRefId);
    rows.push({
      organizationId,
      source: line.source,
      enteredByUserId: line.enteredByUserId ?? null,
      connectorId: line.connectorId ?? null,
      lisDeviceId: line.lisDeviceId ?? null,
      deviceName: line.deviceName ?? null,
      vendor: line.vendor ?? null,
      model: line.model ?? null,
      firmware: line.firmware ?? null,
      protocol: line.protocol ?? null,
      patientIdRaw: line.patientIdRaw ?? null,
      patientRefId,
      sampleKey: line.sampleKey ?? null,
      labOrderIdHint: line.labOrderIdHint ?? null,
      deviceCode: line.deviceCode,
      deviceObxName: line.deviceObxName ?? null,
      analyteCode: line.analyteCode ?? null,
      valueRaw: line.valueRaw,
      unitRaw: line.unitRaw ?? null,
      refRaw: line.refRaw ?? null,
      deviceFlagsJson:
        line.deviceFlags && line.deviceFlags.length > 0 ? JSON.stringify(line.deviceFlags) : null,
      observedAt: line.observedAt,
      rawFrame: line.deviceObservedAt ? deviceObservedAtRawFrame(line.deviceObservedAt) : null,
      unitConverted: line.unitConverted ?? false,
      distState: patientRefId ? "PENDING" : "UNMATCHED",
      dedupeKey: buildRawResultDedupeKey(line),
    });
  }

  const create = rows.length
    ? await prisma.labRawResult.createMany({ data: rows, skipDuplicates: true })
    : { count: 0 };
  const dedupeKeys = rows.map((r) => r.dedupeKey);
  const stored = rows.length
    ? await prisma.labRawResult.findMany({
        where: { dedupeKey: { in: dedupeKeys } },
        select: { id: true, patientRefId: true, dedupeKey: true },
      })
    : [];

  for (const pid of patientIds) {
    await enqueueDistributionJob(organizationId, { patientRefId: pid, reason: "insert" });
  }
  for (const row of stored) {
    if (!row.patientRefId) {
      await enqueueDistributionJob(organizationId, { rawResultId: row.id, reason: "insert" });
    }
  }

  await processDueDistributionJobs(organizationId);

  return {
    accepted: create.count,
    duplicates: skippedAsDuplicate + (rows.length - create.count),
    ids: stored.map((s) => s.id),
  };
}

export async function listRawResults(params: {
  organizationId: string;
  state?: string;
  limit?: number;
}) {
  const take = Math.min(params.limit ?? 100, 500);
  const where: Prisma.LabRawResultWhereInput = {
    organizationId: params.organizationId,
    ...(params.state ? { distState: params.state } : {}),
  };
  return prisma.labRawResult.findMany({
    where,
    orderBy: { receivedAt: "desc" },
    take,
  });
}

export async function reassignRawResult(
  rawId: string,
  organizationId: string,
  patch: { patientRefId?: string; labOrderIdHint?: string },
  actorUserId: string | null,
): Promise<void> {
  const prev = await prisma.labRawResult.findFirst({
    where: { id: rawId, organizationId },
  });
  if (!prev) throw new Error("Not found");
  const patientRefId = patch.patientRefId ?? prev.patientRefId;
  await prisma.labRawResult.update({
    where: { id: rawId },
    data: {
      patientRefId,
      patientIdRaw: patch.patientRefId ? prev.patientIdRaw : prev.patientIdRaw,
      labOrderIdHint: patch.labOrderIdHint ?? prev.labOrderIdHint,
      distState: patientRefId ? "PENDING" : "UNMATCHED",
      distAttempts: 0,
    },
  });
  await recordClinicAudit(
    { userId: actorUserId },
    "LabRawResult",
    rawId,
    "raw_result_reassign",
    { from: prev.patientRefId, to: patientRefId },
  );
  if (patientRefId) {
    await enqueueDistributionJob(organizationId, { patientRefId, rawResultId: rawId, reason: "manual" });
    await distributeForPatient(organizationId, patientRefId);
  }
}

export async function closeRawResult(
  rawId: string,
  organizationId: string,
  reason: string,
  actorUserId: string | null,
  comment?: string,
): Promise<void> {
  await prisma.labRawResult.updateMany({
    where: { id: rawId, organizationId, distState: { not: "CLOSED" } },
    data: {
      distState: "CLOSED",
      closeReason: comment ? `${reason}: ${comment}` : reason,
      closedByUserId: actorUserId,
    },
  });
}

/** Re-open archived buffer row for rematch (web LIS restore). */
export async function restoreRawResult(
  rawId: string,
  organizationId: string,
  actorUserId: string | null,
): Promise<void> {
  const prev = await prisma.labRawResult.findFirst({
    where: { id: rawId, organizationId, distState: "CLOSED" },
  });
  if (!prev) throw new Error("Not found");
  const nextState = prev.patientRefId ? "PENDING" : "UNMATCHED";
  await prisma.labRawResult.update({
    where: { id: rawId },
    data: {
      distState: nextState,
      closeReason: null,
      closedByUserId: null,
    },
  });
  await recordClinicAudit(
    { userId: actorUserId },
    "LabRawResult",
    rawId,
    "raw_result_restore",
    { from: "CLOSED", to: nextState },
  );
  if (prev.patientRefId) {
    await enqueueDistributionJob(organizationId, {
      patientRefId: prev.patientRefId,
      rawResultId: rawId,
      reason: "restore",
    });
    await distributeForPatient(organizationId, prev.patientRefId);
  }
}

export type AppendRawResultVersionInput = {
  organizationId: string;
  patientRefId: string;
  deviceCode: string;
  valueRaw: string;
  editedByUserId: string;
  unitRaw?: string | null;
  analyteCode?: string | null;
  labOrderIdHint?: string | null;
  editReason?: string | null;
  lisDeviceId?: string | null;
  deviceName?: string | null;
  observedAt?: Date;
  idempotencyKey?: string | null;
  /**
   * LabResult this version already updated. The row is audit-only (DISTRIBUTED)
   * and is not handed to the distributor.
   */
  appliedLabResultId?: string | null;
};

export type AppendRawResultVersionResult = {
  id: string;
  supersededId: string | null;
  duplicate: boolean;
};

/** Mark a raw version as already applied to a LabResult (no distributor pass). */
export async function markDistributedTo(
  rawResultId: string,
  labResultId: string,
  meta?: { editReason?: string | null; editedByUserId?: string | null },
): Promise<void> {
  await prisma.labRawResult.update({
    where: { id: rawResultId },
    data: {
      distState: "DISTRIBUTED",
      labResultId,
      distributedAt: new Date(),
      ...(meta?.editReason != null ? { editReason: meta.editReason } : {}),
      ...(meta?.editedByUserId != null
        ? { editedByUserId: meta.editedByUserId, editedAt: new Date() }
        : {}),
    },
  });
}

/**
 * Append-only amendment. Head is the current row for this patient, device code,
 * and order when `labOrderIdHint` is set — a same value on another order is not a duplicate.
 */
export async function appendRawResultVersion(
  input: AppendRawResultVersionInput,
): Promise<AppendRawResultVersionResult> {
  const observedAt = input.observedAt ?? new Date();
  const current = await prisma.labRawResult.findFirst({
    where: {
      organizationId: input.organizationId,
      patientRefId: input.patientRefId,
      deviceCode: input.deviceCode,
      supersededAt: null,
      ...(input.labOrderIdHint ? { labOrderIdHint: input.labOrderIdHint } : {}),
    },
    orderBy: { receivedAt: "desc" },
  });

  if (current && current.valueRaw === input.valueRaw) {
    return { id: current.id, supersededId: null, duplicate: true };
  }

  const idempotencyKey =
    input.idempotencyKey ??
    `amend:${current?.id ?? "new"}:${input.deviceCode}:${observedAt.toISOString()}:${input.valueRaw}`;
  const dedupeKey = buildRawResultDedupeKey({
    organizationId: input.organizationId,
    source: "MANUAL",
    deviceCode: input.deviceCode,
    valueRaw: input.valueRaw,
    observedAt,
    idempotencyKey,
  });

  const existing = await prisma.labRawResult.findUnique({ where: { dedupeKey } });
  if (existing) {
    return { id: existing.id, supersededId: current?.id ?? null, duplicate: true };
  }

  const originRawResultId = current?.originRawResultId ?? current?.id ?? null;

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.labRawResult.create({
      data: {
        organizationId: input.organizationId,
        source: "MANUAL",
        enteredByUserId: input.editedByUserId,
        editedByUserId: input.editedByUserId,
        editedAt: new Date(),
        editReason: input.editReason ?? null,
        lisDeviceId: input.lisDeviceId ?? current?.lisDeviceId ?? null,
        deviceName: input.deviceName ?? current?.deviceName ?? null,
        patientRefId: input.patientRefId,
        labOrderIdHint: input.labOrderIdHint ?? current?.labOrderIdHint ?? null,
        deviceCode: input.deviceCode,
        analyteCode: input.analyteCode ?? current?.analyteCode ?? null,
        valueRaw: input.valueRaw,
        unitRaw: input.unitRaw ?? current?.unitRaw ?? null,
        observedAt,
        distState: input.appliedLabResultId ? "DISTRIBUTED" : "PENDING",
        labResultId: input.appliedLabResultId ?? null,
        distributedAt: input.appliedLabResultId ? new Date() : null,
        distAttempts: 0,
        supersedesId: current?.id ?? null,
        originRawResultId,
        dedupeKey,
      },
    });
    const resolvedOrigin = originRawResultId ?? row.id;
    if (!originRawResultId) {
      await tx.labRawResult.update({
        where: { id: row.id },
        data: { originRawResultId: resolvedOrigin },
      });
    }
    if (current) {
      await tx.labRawResult.update({
        where: { id: current.id },
        data: { supersededAt: new Date(), supersededById: row.id },
      });
    }
    return { ...row, originRawResultId: resolvedOrigin };
  });

  if (!input.appliedLabResultId) {
    await enqueueDistributionJob(input.organizationId, {
      patientRefId: input.patientRefId,
      rawResultId: created.id,
      reason: "amend",
    });
    await processDueDistributionJobs(input.organizationId);
  }

  await recordClinicAudit(
    { userId: input.editedByUserId },
    "LabRawResult",
    created.id,
    "raw_result_amend",
    {
      supersededId: current?.id ?? null,
      deviceCode: input.deviceCode,
      valueRaw: input.valueRaw,
      editReason: input.editReason ?? null,
    },
  );

  return {
    id: created.id,
    supersededId: current?.id ?? null,
    duplicate: false,
  };
}

export class LabOrderNotFoundError extends Error {
  readonly code = "LAB_ORDER_NOT_FOUND";
  constructor(message = "Lab order not found") {
    super(message);
    this.name = "LabOrderNotFoundError";
  }
}

/** Saved LabResult rows did not take the submitted values. */
export class LabResultNotUpdatedError extends Error {
  readonly code = "LAB_RESULT_NOT_UPDATED";
  constructor(message = "Lab result was not updated") {
    super(message);
    this.name = "LabResultNotUpdatedError";
  }
}

type CorrectionLine = { code: string; value: string; unit?: string; editReason?: string };

function storedValue(value: string | null | undefined): string {
  return (value ?? "").trim();
}

async function loadOrderResults(orderId: string) {
  return prisma.labResult.findMany({
    where: { labOrderItem: { labOrderId: orderId } },
    select: {
      id: true,
      code: true,
      value: true,
      unit: true,
      refMin: true,
      refMax: true,
      normTextEn: true,
      normTextRu: true,
      normTextAz: true,
      flag: true,
    },
  });
}

/**
 * Correction of a saved order: write LabResult in place (status unchanged), then
 * append a DISTRIBUTED raw version for the audit trail. Does not rely on the distributor.
 */
export async function correctLabOrderResultsViaBuffer(params: {
  organizationId: string;
  orderId: string;
  patientRefId: string;
  editedByUserId: string;
  lines: CorrectionLine[];
  lisDeviceId?: string | null;
  deviceName?: string | null;
  idempotencyKey?: string | null;
}): Promise<{
  written: NonNullable<Awaited<ReturnType<typeof writeLabResultsForOrder>>>;
  rawIds: string[];
}> {
  const beforeRows = await loadOrderResults(params.orderId);
  const beforeByCode = new Map(beforeRows.map((row) => [row.code, row]));
  const requested = new Set<string>();
  // Do not copy LabResult.flag. enrichOne keeps an explicit CRITICAL and would
  // leave a corrected in-range value flagged critical.
  const writeLines: ResultLineInput[] = [];
  for (const line of params.lines) {
    requested.add(line.code);
    const prev = beforeByCode.get(line.code);
    writeLines.push({
      code: line.code,
      value: line.value,
      unit: line.unit ?? prev?.unit ?? undefined,
      refMin: prev?.refMin ?? undefined,
      refMax: prev?.refMax ?? undefined,
      normTextEn: prev?.normTextEn ?? undefined,
      normTextRu: prev?.normTextRu ?? undefined,
      normTextAz: prev?.normTextAz ?? undefined,
    });
  }
  for (const row of beforeRows) {
    if (requested.has(row.code)) continue;
    writeLines.push({
      code: row.code,
      value: row.value,
      unit: row.unit ?? undefined,
      refMin: row.refMin ?? undefined,
      refMax: row.refMax ?? undefined,
      normTextEn: row.normTextEn ?? undefined,
      normTextRu: row.normTextRu ?? undefined,
      normTextAz: row.normTextAz ?? undefined,
    });
  }

  const written = await writeLabResultsForOrder(params.orderId, writeLines, {
    preservePublication: true,
    entrySource: "MANUAL",
    enteredByUserId: params.editedByUserId,
  });
  if (!written) throw new LabOrderNotFoundError();

  const afterRows = await loadOrderResults(params.orderId);
  const afterByCode = new Map(afterRows.map((row) => [row.code, row]));
  const changed = params.lines.filter((line) => {
    const next = afterByCode.get(line.code);
    const prev = beforeByCode.get(line.code);
    return Boolean(next) && storedValue(next?.value) !== storedValue(prev?.value);
  });
  if (changed.length === 0) throw new LabResultNotUpdatedError();

  const changedCodes = new Set(changed.map((line) => line.code));
  const rawIds: string[] = [];
  for (const [idx, line] of changed.entries()) {
    const saved = afterByCode.get(line.code);
    if (!saved) continue;
    const reason = line.editReason ?? "order_correction";
    const lineKey = params.idempotencyKey
      ? `${params.idempotencyKey}:${line.code}:${idx}`
      : undefined;
    const appended = await appendRawResultVersion({
      organizationId: params.organizationId,
      patientRefId: params.patientRefId,
      labOrderIdHint: params.orderId,
      deviceCode: line.code,
      analyteCode: line.code,
      valueRaw: line.value,
      unitRaw: line.unit ?? null,
      editedByUserId: params.editedByUserId,
      editReason: reason,
      lisDeviceId: params.lisDeviceId ?? null,
      deviceName: params.deviceName ?? null,
      idempotencyKey: lineKey,
      appliedLabResultId: saved.id,
    });
    await markDistributedTo(appended.id, saved.id, {
      editReason: reason,
      editedByUserId: params.editedByUserId,
    });
    rawIds.push(appended.id);
    await recordClinicAudit(
      { userId: params.editedByUserId },
      "LabResult",
      saved.id,
      "lab_result_corrected",
      {
        old: prevValue(beforeByCode.get(line.code)?.value),
        new: saved.value,
        reason,
        editedByUserId: params.editedByUserId,
        at: new Date().toISOString(),
        rawResultId: appended.id,
        correctedAfterPublication: true,
        orderId: params.orderId,
      },
    );
  }

  return {
    written: {
      ...written,
      savedCodes: changed.map((line) => line.code),
      skippedCodes: params.lines.filter((line) => !changedCodes.has(line.code)).map((line) => line.code),
    },
    rawIds,
  };
}

function prevValue(value: string | null | undefined): string | null {
  const trimmed = storedValue(value);
  return trimmed ? trimmed : null;
}

/**
 * Patient-board MANUAL save. Applies onto the order's LabResult immediately.
 * Device ingest stays on the buffer and may CONFLICT.
 */
export async function applyManualBoardResults(params: {
  organizationId: string;
  labOrderId: string;
  editedByUserId: string;
  lines: CorrectionLine[];
  idempotencyKey?: string | null;
}): Promise<{ accepted: number; duplicates: number; ids: string[] }> {
  const order = await prisma.labOrder.findFirst({
    where: { id: params.labOrderId, organizationId: params.organizationId },
    select: { id: true, patientRefId: true },
  });
  if (!order) throw new LabOrderNotFoundError();
  const corrected = await correctLabOrderResultsViaBuffer({
    organizationId: params.organizationId,
    orderId: order.id,
    patientRefId: order.patientRefId,
    editedByUserId: params.editedByUserId,
    lines: params.lines.map((line) => ({
      ...line,
      editReason: line.editReason ?? "manual_board",
    })),
    idempotencyKey: params.idempotencyKey,
  });
  return {
    accepted: corrected.written.savedCodes.length,
    duplicates: corrected.written.skippedCodes.length,
    ids: corrected.rawIds,
  };
}