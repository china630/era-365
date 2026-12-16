import { prisma } from "@/lib/prisma";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { getDeviceType, inferDeviceTypeId, matchRawToDevice } from "@/domain/lis/lis-device-type";
import { importDevicesFromListeners } from "@/domain/lis/lis-device-admin.service";
import { buildRawResultDedupeKey } from "@/domain/lab/lab-raw-results.service";

const REDISTRIBUTE_REASONS = ["NO_DEVICE", "NO_CODE_MAP"] as const;

export type BackfillReport = {
  dryRun: boolean;
  connectorId: string;
  devicesCreated: number;
  rawMatched: number;
  rawAmbiguous: number;
  rawUnmatched: number;
  rawRedistributed: number;
  rawSkipped: number;
  rawDedupeCollisions: number;
  patients: number;
};

type RawRow = {
  id: string;
  patientRefId: string | null;
  deviceName: string | null;
  vendor: string | null;
  model: string | null;
  protocol: string | null;
  lisDeviceId: string | null;
  distState: string;
  distReason: string | null;
  labResultId: string | null;
  source: string;
  sampleKey: string | null;
  deviceCode: string;
  valueRaw: string;
  observedAt: Date;
  connectorId: string | null;
};

function canRedistribute(row: RawRow): boolean {
  if (row.labResultId) return false;
  if (row.distState === "DISTRIBUTED") return false;
  return row.distState === "UNRECOGNIZED" && REDISTRIBUTE_REASONS.includes(row.distReason as (typeof REDISTRIBUTE_REASONS)[number]);
}

/**
 * For one connector: create missing lis_device rows from observed device names
 * (no runtime config, so a live listener's ports and ACK are not overwritten),
 * fill null lisDeviceId, then re-queue UNRECOGNIZED NO_DEVICE / NO_CODE_MAP rows.
 * DISTRIBUTED rows and rows that already point at a LabResult are left as they are.
 */
export async function backfillConnectorDevices(params: {
  organizationId: string;
  connectorId: string;
  actorUserId: string | null;
  dryRun: boolean;
}): Promise<BackfillReport> {
  const connector = await prisma.lisConnector.findFirst({
    where: { id: params.connectorId, organizationId: params.organizationId },
    select: { id: true },
  });
  if (!connector) throw new Error("Connector not found");

  const raws = (await prisma.labRawResult.findMany({
    where: {
      organizationId: params.organizationId,
      connectorId: params.connectorId,
      supersededAt: null,
    },
    select: {
      id: true,
      patientRefId: true,
      deviceName: true,
      vendor: true,
      model: true,
      protocol: true,
      lisDeviceId: true,
      distState: true,
      distReason: true,
      labResultId: true,
      source: true,
      sampleKey: true,
      deviceCode: true,
      valueRaw: true,
      observedAt: true,
      connectorId: true,
    },
  })) as RawRow[];

  const names = new Map<string, { deviceName: string; vendor: string | null; model: string | null; protocol: string | null }>();
  for (const raw of raws) {
    const name = (raw.deviceName ?? "").trim();
    if (!name || names.has(name.toLowerCase())) continue;
    names.set(name.toLowerCase(), {
      deviceName: name,
      vendor: raw.vendor,
      model: raw.model,
      protocol: raw.protocol,
    });
  }

  let devicesCreated = 0;
  if (!params.dryRun && names.size) {
    const existing = await prisma.lisDevice.findMany({
      where: { organizationId: params.organizationId, connectorId: params.connectorId },
      select: { name: true },
    });
    const have = new Set(existing.map((d) => d.name.toLowerCase()));
    const missing = [...names.values()].filter((n) => !have.has(n.deviceName.toLowerCase()));
    if (missing.length) {
      const imported = await importDevicesFromListeners(
        params.organizationId,
        params.connectorId,
        params.actorUserId,
        missing.map((n) => {
          const typeId = inferDeviceTypeId({
            name: n.deviceName,
            vendor: n.vendor,
            model: n.model,
            protocol: n.protocol,
            device: n.deviceName,
          });
          const type = getDeviceType(typeId);
          return {
            name: n.deviceName,
            device: type?.driver,
            driver: type?.driver,
          };
        }),
      );
      devicesCreated = imported.created;
    }
  } else if (params.dryRun) {
    const existing = await prisma.lisDevice.findMany({
      where: { organizationId: params.organizationId, connectorId: params.connectorId },
      select: { name: true },
    });
    const have = new Set(existing.map((d) => d.name.toLowerCase()));
    devicesCreated = [...names.keys()].filter((n) => !have.has(n)).length;
  }

  const devices = await prisma.lisDevice.findMany({
    where: { organizationId: params.organizationId, connectorId: params.connectorId },
    select: { id: true, name: true, deviceTypeId: true, vendor: true, model: true, protocol: true },
  });
  if (params.dryRun) {
    for (const n of names.values()) {
      if (devices.some((d) => d.name.toLowerCase() === n.deviceName.toLowerCase())) continue;
      const typeId = inferDeviceTypeId({
        name: n.deviceName,
        vendor: n.vendor,
        model: n.model,
        protocol: n.protocol,
        device: n.deviceName,
      });
      const type = getDeviceType(typeId);
      devices.push({
        id: `dry:${n.deviceName}`,
        name: n.deviceName,
        deviceTypeId: typeId,
        vendor: type?.vendor ?? n.vendor,
        model: type?.model ?? n.model,
        protocol: type?.protocol ?? n.protocol,
      });
    }
  }

  let rawMatched = 0;
  let rawAmbiguous = 0;
  let rawUnmatched = 0;
  let rawRedistributed = 0;
  let rawSkipped = 0;
  let rawDedupeCollisions = 0;
  const patients = new Set<string>();
  const assignments: Array<{
    id: string;
    deviceId: string;
    patientRefId: string | null;
    requeue: boolean;
    raw: RawRow;
    dedupeKey: string;
  }> = [];

  for (const raw of raws) {
    if (
      raw.distState === "DISTRIBUTED" ||
      raw.distState === "RELEASED" ||
      raw.distState === "RECALLED" ||
      raw.labResultId
    ) {
      rawSkipped += 1;
      continue;
    }
    let deviceId = raw.lisDeviceId;
    if (!deviceId) {
      const match = matchRawToDevice(raw, devices);
      if (match.kind === "ambiguous") {
        rawAmbiguous += 1;
        continue;
      }
      if (match.kind === "none") {
        rawUnmatched += 1;
        continue;
      }
      deviceId = match.deviceId;
      rawMatched += 1;
    }
    const requeue = canRedistribute(raw) || (!raw.lisDeviceId && raw.distState === "UNRECOGNIZED");
    if (!requeue && raw.lisDeviceId) continue;
    const nextKey = buildRawResultDedupeKey({
      organizationId: params.organizationId,
      source: raw.source === "MANUAL" ? "MANUAL" : "INSTRUMENT",
      lisDeviceId: deviceId,
      connectorId: raw.connectorId,
      sampleKey: raw.sampleKey,
      deviceCode: raw.deviceCode,
      valueRaw: raw.valueRaw,
      observedAt: raw.observedAt,
    });
    const clash = await prisma.labRawResult.findFirst({
      where: {
        organizationId: params.organizationId,
        dedupeKey: nextKey,
        NOT: { id: raw.id },
      },
      select: { id: true },
    });
    if (clash) {
      rawDedupeCollisions += 1;
      continue;
    }
    if (requeue) rawRedistributed += 1;
    if (raw.patientRefId) patients.add(raw.patientRefId);
    assignments.push({ id: raw.id, deviceId, patientRefId: raw.patientRefId, requeue, raw, dedupeKey: nextKey });
  }

  if (!params.dryRun) {
    const distributedPatients = new Set<string>();
    let assigned = 0;
    for (const row of assignments) {
      try {
        await prisma.labRawResult.update({
          where: { id: row.id },
          data: {
            lisDeviceId: row.deviceId,
            dedupeKey: row.dedupeKey,
            ...(row.requeue ? { distState: "PENDING", distReason: null } : {}),
          },
        });
        assigned += 1;
        if (row.patientRefId && row.requeue) distributedPatients.add(row.patientRefId);
      } catch (err) {
        if (!isUniqueDedupeClash(err)) throw err;
        rawDedupeCollisions += 1;
      }
    }
    if (assigned) {
      await recordClinicAudit(
        { userId: params.actorUserId },
        "LisConnector",
        params.connectorId,
        "lis_device_backfill",
        {
          devicesCreated,
          assigned,
          redistributed: distributedPatients.size,
          dedupeCollisions: rawDedupeCollisions,
        },
      );
    }
    const { distributeForPatient } = await import("@/domain/lab/lab-distributor.service");
    for (const patientRefId of distributedPatients) {
      await distributeForPatient(params.organizationId, patientRefId);
    }
  }

  return {
    dryRun: params.dryRun,
    connectorId: params.connectorId,
    devicesCreated,
    rawMatched,
    rawAmbiguous,
    rawUnmatched,
    rawRedistributed,
    rawSkipped,
    rawDedupeCollisions,
    patients: patients.size,
  };
}

function isUniqueDedupeClash(err: unknown): boolean {
  return typeof err === "object" && err !== null && "code" in err && (err as { code: string }).code === "P2002";
}
