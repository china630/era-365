import type { LisRawResultsRequest, LisResultSetRequest } from "@era/contracts";
import { resolveInstrumentObservedAt } from "@/domain/lab/lab-instrument-clock";
import type { StoreRawResultLineInput } from "@/domain/lab/lab-raw-results.service";

function observationForLine(params: {
  source: "INSTRUMENT" | "MANUAL";
  instrumentAt: Date | null;
  connectorReceivedAt: Date;
}): { observedAt: Date; deviceObservedAt: string | null } {
  if (params.source === "MANUAL") {
    return {
      observedAt: params.instrumentAt ?? params.connectorReceivedAt,
      deviceObservedAt: null,
    };
  }
  return resolveInstrumentObservedAt({
    instrumentAt: params.instrumentAt,
    connectorReceivedAt: params.connectorReceivedAt,
  });
}

export function mapResultSetToRawLines(params: {
  organizationId: string;
  connectorId?: string | null;
  body: LisResultSetRequest & {
    vendor?: string;
    model?: string;
    firmware?: string;
    protocol?: string;
    patientIdRaw?: string;
  };
  source?: "INSTRUMENT" | "MANUAL";
  enteredByUserId?: string | null;
  labOrderIdHint?: string | null;
  lisResultSetId?: string | null;
  patientRefId?: string | null;
}): StoreRawResultLineInput[] {
  const connectorReceivedAt = new Date(params.body.receivedAt);
  const source = params.source ?? "INSTRUMENT";
  const clock = observationForLine({
    source,
    instrumentAt: params.body.observedAt ? new Date(params.body.observedAt) : null,
    connectorReceivedAt,
  });
  const patientIdRaw =
    params.body.patientIdRaw ??
    params.body.patientRefCode ??
    params.body.barcode ??
    params.body.deviceSampleId ??
    null;
  return params.body.lines.map((line) => ({
    organizationId: params.organizationId,
    source,
    enteredByUserId: params.enteredByUserId,
    connectorId: params.connectorId,
    lisDeviceId: params.body.deviceId,
    patientIdRaw,
    sampleKey: params.body.barcode ?? params.body.deviceSampleId ?? null,
    labOrderIdHint: params.labOrderIdHint ?? params.body.match?.labOrderId ?? null,
    deviceCode: line.deviceCode,
    deviceObxName: line.deviceName ?? null,
    valueRaw: line.value,
    unitRaw: line.unit ?? null,
    refRaw: line.refMin || line.refMax ? `${line.refMin ?? ""}-${line.refMax ?? ""}` : null,
    deviceFlags: line.deviceFlags,
    observedAt: clock.observedAt,
    deviceObservedAt: clock.deviceObservedAt,
    unitConverted: line.unitConverted ?? false,
    idempotencyKey: `${params.body.idempotencyKey}:${line.deviceCode}`,
    vendor: params.body.vendor,
    model: params.body.model,
    firmware: params.body.firmware,
    protocol: params.body.protocol,
    lisResultSetId: params.lisResultSetId,
    patientRefId: params.patientRefId,
  }));
}

export function mapRawResultsRequestToLines(params: {
  organizationId: string;
  connectorId?: string | null;
  body: LisRawResultsRequest;
  enteredByUserId?: string | null;
}): StoreRawResultLineInput[] {
  const receivedAt = params.body.receivedAt ? new Date(params.body.receivedAt) : new Date();
  const patientIdRaw = params.body.patientIdRaw ?? params.body.patientRefCode ?? null;
  const topKey = params.body.idempotencyKey ?? undefined;
  const source = params.body.source === "MANUAL" ? "MANUAL" : "INSTRUMENT";
  return params.body.lines.map((line, idx) => {
    const clock = observationForLine({
      source,
      instrumentAt: line.observedAt ? new Date(line.observedAt) : null,
      connectorReceivedAt: receivedAt,
    });
    const lineKey = topKey ? `${topKey}:${line.deviceCode}:${idx}` : null;
    return {
      organizationId: params.organizationId,
      source,
      enteredByUserId: params.enteredByUserId ?? params.body.enteredByUserId ?? null,
      connectorId: params.connectorId ?? params.body.connectorId ?? null,
      lisDeviceId: params.body.lisDeviceId ?? null,
      deviceName: params.body.deviceName ?? line.deviceName ?? null,
      vendor: params.body.vendor ?? null,
      model: params.body.model ?? null,
      firmware: params.body.firmware ?? null,
      protocol: params.body.protocol ?? null,
      patientIdRaw,
      sampleKey: params.body.sampleKey ?? null,
      labOrderIdHint: params.body.labOrderId ?? null,
      deviceCode: line.deviceCode,
      deviceObxName: line.deviceName ?? null,
      analyteCode: line.analyteCode ?? null,
      valueRaw: line.valueRaw,
      unitRaw: line.unitRaw ?? null,
      refRaw: line.refRaw ?? null,
      deviceFlags: line.deviceFlags,
      observedAt: clock.observedAt,
      deviceObservedAt: clock.deviceObservedAt,
      unitConverted: line.unitConverted ?? false,
      idempotencyKey: lineKey,
    };
  });
}