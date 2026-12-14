import { type SatelliteTransactionClient } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";
import { getClinicHotelOrganizationId } from "@/domain/physio/clinic-cutover.service";
import {
  OUTBOX_FLAGGED,
  OUTBOX_PENDING,
  OUTBOX_SENT,
  departmentBusinessDate,
  nextOutboxAttemptAt,
  planKeyedOutboxRows,
  planProcedureOutboxRows,
  type ProcedureOutboxPlan,
} from "@/domain/procedure/consumable-outbox-policy";
import type { ResolvedConsumableDelivery } from "@/domain/procedure/consumable-delivery";

type HotelPayload = {
  organizationId: string;
  clinicOrganizationId?: string;
  businessDate: string;
  sku: string;
  qty: number;
  source: string;
  sourceRef: string;
};

function logConsumable(message: string) {
  console.warn(`[clinic-consumable] ${message}`);
}

async function postHotelConsumption(payload: HotelPayload) {
  const {
    PEER_SATELLITE_HOTEL,
    resolvePeerSatelliteBaseUrl,
    resolveSatelliteEventServiceToken,
  } = await import("@era/satellite-kit");
  const secret = resolveSatelliteEventServiceToken();
  if (!secret) throw new Error("SATELLITE_EVENT_SERVICE_TOKEN not configured");
  const base = (
    await resolvePeerSatelliteBaseUrl({
      organizationId: payload.organizationId,
      satelliteKey: PEER_SATELLITE_HOTEL,
    })
  ).baseUrl;
  const res = await fetch(`${base}/api/internal/v1/consumption`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${secret}`,
    },
    body: JSON.stringify({
      organizationId: payload.organizationId,
      businessDate: payload.businessDate,
      sku: payload.sku,
      qty: payload.qty,
      source: payload.source,
      sourceRef: payload.sourceRef,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Hotel consumption failed (${res.status})`);
  }
}

export async function fetchHotelBusinessDate(hotelOrganizationId: string): Promise<string> {
  const {
    PEER_SATELLITE_HOTEL,
    resolvePeerSatelliteBaseUrl,
    resolveSatelliteEventServiceToken,
  } = await import("@era/satellite-kit");
  const secret = resolveSatelliteEventServiceToken();
  if (!secret) throw new Error("SATELLITE_EVENT_SERVICE_TOKEN not configured");
  const base = (
    await resolvePeerSatelliteBaseUrl({
      organizationId: hotelOrganizationId,
      satelliteKey: PEER_SATELLITE_HOTEL,
    })
  ).baseUrl;
  const url = `${base}/api/internal/v1/business-date?organizationId=${encodeURIComponent(hotelOrganizationId)}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${secret}` },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Hotel business date failed (${res.status})`);
  }
  const body = (await res.json()) as { businessDate?: string };
  const ymd = departmentBusinessDate(body.businessDate);
  if (!ymd) throw new Error("Hotel business date missing");
  return ymd;
}

/**
 * Department clinic only. Does not write and does not throw when the hotel
 * organization or business day cannot be resolved: the caller stores a FLAGGED row.
 * A standalone clinic returns no rows and keeps the finance procedure event.
 */
export async function planProcedureConsumableOutbox(
  orderId: string,
  lines: Array<{ sku?: string | null; qty?: number | null }>,
  delivery?: ResolvedConsumableDelivery,
): Promise<ProcedureOutboxPlan[]> {
  const organizationId = requestOrganizationId();
  if (!organizationId) return [];
  const resolved =
    delivery ??
    (await (
      await import("@/domain/procedure/service-consumable-resolver")
    ).resolveClinicConsumableDelivery());
  if (resolved !== "NIGHT_AUDIT") return [];

  let hotelOrganizationId: string | null = null;
  let hotelProblem: string | null = null;
  try {
    hotelOrganizationId = await getClinicHotelOrganizationId(organizationId);
  } catch (err) {
    hotelProblem = err instanceof Error ? err.message : "hotelOrganizationId lookup failed";
  }
  if (!hotelOrganizationId) {
    hotelProblem = hotelProblem ?? "hotelOrganizationId missing";
    logConsumable(`hotelOrganizationId missing org=${organizationId} order=${orderId}`);
  }

  let businessDate: string | null = null;
  if (hotelOrganizationId) {
    try {
      businessDate = await fetchHotelBusinessDate(hotelOrganizationId);
    } catch (err) {
      hotelProblem = err instanceof Error ? err.message : "hotel business date unavailable";
      logConsumable(
        `hotel business date unavailable org=${organizationId} hotelOrg=${hotelOrganizationId} order=${orderId}`,
      );
    }
  }

  return planProcedureOutboxRows({
    orderId,
    clinicOrganizationId: organizationId,
    hotelOrganizationId,
    businessDate,
    lines,
    hotelProblem,
  });
}

/** Pre-keyed lines (lab specimen, diagnostic order). Night audit only. Does not throw. */
export async function planKeyedConsumableOutbox(
  label: string,
  rows: Array<{ sourceRef: string; sku: string; qty: number }>,
  delivery: ResolvedConsumableDelivery,
): Promise<ProcedureOutboxPlan[]> {
  const organizationId = requestOrganizationId();
  if (!organizationId || delivery !== "NIGHT_AUDIT" || rows.length === 0) return [];
  let hotelOrganizationId: string | null = null;
  let hotelProblem: string | null = null;
  try {
    hotelOrganizationId = await getClinicHotelOrganizationId(organizationId);
  } catch (err) {
    hotelProblem = err instanceof Error ? err.message : "hotelOrganizationId lookup failed";
  }
  if (!hotelOrganizationId) {
    hotelProblem = hotelProblem ?? "hotelOrganizationId missing";
    logConsumable(`hotelOrganizationId missing org=${organizationId} ref=${label}`);
  }
  let businessDate: string | null = null;
  if (hotelOrganizationId) {
    try {
      businessDate = await fetchHotelBusinessDate(hotelOrganizationId);
    } catch (err) {
      hotelProblem = err instanceof Error ? err.message : "hotel business date unavailable";
      logConsumable(
        `hotel business date unavailable org=${organizationId} hotelOrg=${hotelOrganizationId} ref=${label}`,
      );
    }
  }
  return planKeyedOutboxRows({
    clinicOrganizationId: organizationId,
    hotelOrganizationId,
    businessDate,
    hotelProblem,
    rows,
  });
}

export async function writeProcedureOutboxRows(
  tx: SatelliteTransactionClient | typeof prisma,
  rows: ProcedureOutboxPlan[],
) {
  for (const row of rows) {
    await tx.consumptionOutbox.upsert({
      where: { sourceRef: row.sourceRef },
      create: {
        organizationId: row.organizationId,
        sourceRef: row.sourceRef,
        payloadJson: row.payloadJson,
        status: row.status,
        lastError: row.lastError,
        flaggedReason: row.flaggedReason,
        attempts: 0,
      },
      update: {},
    });
  }
}

async function rehydratePayload(row: {
  organizationId: string;
  payloadJson: string;
}): Promise<{ payload: HotelPayload | null; flaggedReason: string | null }> {
  const payload = JSON.parse(row.payloadJson) as HotelPayload;
  const clinicOrg = payload.clinicOrganizationId?.trim() || row.organizationId;
  let hotelOrg = payload.organizationId?.trim() || "";
  if (!hotelOrg) {
    try {
      hotelOrg = (await getClinicHotelOrganizationId(clinicOrg))?.trim() ?? "";
    } catch (err) {
      const message = err instanceof Error ? err.message : "hotelOrganizationId lookup failed";
      return { payload: null, flaggedReason: message };
    }
  }
  if (!hotelOrg) {
    return { payload: null, flaggedReason: "hotelOrganizationId missing" };
  }
  let businessDate = departmentBusinessDate(payload.businessDate);
  if (!businessDate) {
    try {
      businessDate = await fetchHotelBusinessDate(hotelOrg);
    } catch (err) {
      const message = err instanceof Error ? err.message : "hotel business date unavailable";
      return { payload: null, flaggedReason: message };
    }
  }
  return {
    payload: {
      organizationId: hotelOrg,
      clinicOrganizationId: clinicOrg,
      businessDate,
      sku: payload.sku,
      qty: payload.qty,
      source: payload.source || "clinic",
      sourceRef: payload.sourceRef,
    },
    flaggedReason: null,
  };
}

async function deferRow(
  id: string,
  attempts: number,
  reason: string,
  status: typeof OUTBOX_PENDING | typeof OUTBOX_FLAGGED,
) {
  const now = new Date();
  await prisma.consumptionOutbox.update({
    where: { id },
    data: {
      status,
      attempts,
      lastError: reason.slice(0, 500),
      flaggedReason: status === OUTBOX_FLAGGED ? reason.slice(0, 500) : null,
      nextAttemptAt: nextOutboxAttemptAt(attempts, now),
    },
  });
}

/** Retry PENDING and FLAGGED rows that are due. Idempotent at the hotel by sourceRef. */
export async function flushConsumptionOutbox() {
  const now = new Date();
  const pending = await prisma.consumptionOutbox.findMany({
    where: {
      status: { in: [OUTBOX_PENDING, OUTBOX_FLAGGED] },
      OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: now } }],
    },
    orderBy: { createdAt: "asc" },
    take: 50,
  });
  for (const row of pending) {
    try {
      const ready = await rehydratePayload(row);
      if (!ready.payload) {
        logConsumable(`outbox flagged sourceRef=${row.sourceRef} reason=${ready.flaggedReason}`);
        await deferRow(row.id, row.attempts + 1, ready.flaggedReason ?? "not ready", OUTBOX_FLAGGED);
        continue;
      }
      await postHotelConsumption(ready.payload);
      await prisma.consumptionOutbox.update({
        where: { id: row.id },
        data: {
          status: OUTBOX_SENT,
          sentAt: new Date(),
          lastError: null,
          flaggedReason: null,
          nextAttemptAt: null,
          payloadJson: JSON.stringify(ready.payload),
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Hotel consumption failed";
      logConsumable(`outbox retry failed sourceRef=${row.sourceRef}`);
      await deferRow(row.id, row.attempts + 1, message, OUTBOX_PENDING);
    }
  }
}

/** @deprecated Planning is separate so completion can commit status and rows together. */
export async function enqueueProcedureConsumables(
  orderId: string,
  lines: Array<{ sku?: string | null; qty?: number | null }>,
) {
  const rows = await planProcedureConsumableOutbox(orderId, lines);
  if (rows.length === 0) return;
  await writeProcedureOutboxRows(prisma, rows);
  await flushConsumptionOutbox();
}
