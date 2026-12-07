import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { bakuDateKey, bakuDayBounds } from "@/lib/baku-day";

/** Order statuses that no longer accept device results (the distributor never overwrites them). */
export const CLOSED_ORDER_STATUSES = ["PUBLISHED", "COMPLETED", "CANCELLED"] as const;
export type ClosedOrderStatus = (typeof CLOSED_ORDER_STATUSES)[number];

const CLOSED_REASON_PREFIX = "ORDER_CLOSED:";

export function isClosedOrderStatus(status: string | null | undefined): status is ClosedOrderStatus {
  return !!status && (CLOSED_ORDER_STATUSES as readonly string[]).includes(status);
}

/** `dist_reason` marker written when a device result lands in storage because its order is closed. */
export function closedOrderReason(status: ClosedOrderStatus): string {
  return `${CLOSED_REASON_PREFIX}${status}`;
}

export function parseClosedOrderReason(reason: string | null | undefined): ClosedOrderStatus | null {
  if (!reason || !reason.startsWith(CLOSED_REASON_PREFIX)) return null;
  const status = reason.slice(CLOSED_REASON_PREFIX.length);
  return isClosedOrderStatus(status) ? status : null;
}

/**
 * Finds a closed order (published/completed/cancelled) of the patient that contains the analyte,
 * using the same visit / episode / Baku-day scope as the open-order lookup.
 */
export async function findClosedOrderForAnalyte(params: {
  organizationId: string;
  patientRefId: string;
  analyteCode: string;
  anchor: Date;
  visitId: string | null;
  clinicalEpisodeId: string | null;
}): Promise<{ id: string; status: ClosedOrderStatus } | null> {
  const { start, end } = bakuDayBounds(bakuDateKey(params.anchor));
  const scope = [
    params.visitId ? { visitId: params.visitId } : undefined,
    params.clinicalEpisodeId ? { clinicalEpisodeId: params.clinicalEpisodeId } : undefined,
    { createdAt: { gte: start, lt: end } },
  ].filter(Boolean) as Prisma.LabOrderWhereInput[];
  const order = await prisma.labOrder.findFirst({
    where: {
      organizationId: params.organizationId,
      patientRefId: params.patientRefId,
      status: { in: [...CLOSED_ORDER_STATUSES] },
      OR: scope,
      items: {
        some: { diagnosticService: { analytes: { some: { code: params.analyteCode } } } },
      },
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, status: true },
  });
  if (!order || !isClosedOrderStatus(order.status)) return null;
  return { id: order.id, status: order.status };
}

/** Per-result answer for the connector. Only additive: old connectors ignore it. */
export type RawResultOutcome = {
  id: string;
  distState: string;
  /** `CLOSED` when the order is already published/completed/cancelled, else the distribution state. */
  status: string;
  orderClosed: boolean;
  orderStatus: ClosedOrderStatus | null;
};

export function toRawResultOutcome(row: {
  id: string;
  distState: string;
  distReason: string | null;
}): RawResultOutcome {
  const orderStatus = parseClosedOrderReason(row.distReason);
  return {
    id: row.id,
    distState: row.distState,
    status: orderStatus ? "CLOSED" : row.distState,
    orderClosed: orderStatus !== null,
    orderStatus,
  };
}

export async function loadRawResultOutcomes(
  organizationId: string,
  ids: string[],
): Promise<RawResultOutcome[]> {
  if (ids.length === 0) return [];
  const rows = await prisma.labRawResult.findMany({
    where: { organizationId, id: { in: ids } },
    select: { id: true, distState: true, distReason: true },
  });
  return rows.map((r) => toRawResultOutcome({ id: r.id, distState: String(r.distState), distReason: r.distReason }));
}
