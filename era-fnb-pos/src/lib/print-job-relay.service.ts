import type { Prisma } from "@prisma/client";
import type { SatelliteTransactionClient } from "@era/satellite-kit/tenancy";
import { prisma } from "@/lib/prisma";
import { mergeRelayPayload } from "@/lib/relay-print-payload";
import {
  payloadIsRelayPrintable,
  type KitchenRenderV1,
  type PrecheckRenderV1,
} from "@/lib/kitchen-render-v1";
import { rebuildRelayPayloadForJob } from "@/lib/print-job-rebuild";
import {
  isAutoRetryEligibleLastError,
  PRINT_ERROR_OUTCOME_UNKNOWN,
  PRINT_ERROR_PRINTER_UNREACHABLE,
} from "@/lib/print-job-relay-errors";

export { PRINT_ERROR_OUTCOME_UNKNOWN, PRINT_ERROR_PRINTER_UNREACHABLE } from "@/lib/print-job-relay-errors";

type RelayTx = SatelliteTransactionClient | Prisma.TransactionClient;

/** Unacked PRINTING+DELIVERED jobs older than this become FAILED (outcome unknown). */
export const RELAY_PRINT_OUTCOME_TIMEOUT_MS = 5 * 60 * 1000;

export async function createRelayJobInTx(
  tx: RelayTx,
  input: {
    organizationId: string;
    ticketId: string;
    type: string;
    meta: Record<string, unknown>;
    payloadB64: string;
    printerId: string;
    fnbPrinterId: string;
    relayDeviceId: string | null;
    clientOpId: string | null;
    kitchenRenderV1?: KitchenRenderV1;
    precheckRenderV1?: PrecheckRenderV1;
  },
) {
  const structured = Boolean(input.kitchenRenderV1 || input.precheckRenderV1);
  const hasRelay = Boolean(input.relayDeviceId && (input.payloadB64 || structured));
  const created = await tx.printJob.create({
    data: {
      organizationId: input.organizationId,
      ticketId: input.ticketId,
      type: input.type,
      status: hasRelay ? "QUEUED" : "FAILED",
      fnbPrinterId: input.fnbPrinterId,
      relayDeviceId: hasRelay ? input.relayDeviceId : null,
      relayStatus: hasRelay ? "PENDING" : null,
      lastError: hasRelay ? null : "Printer relay not configured",
      clientOpId: input.clientOpId,
      payload: mergeRelayPayload(input.meta, input.payloadB64, input.printerId, {
        kitchenRenderV1: input.kitchenRenderV1,
        precheckRenderV1: input.precheckRenderV1,
      }),
    },
  });
  await tx.printJob.update({
    where: { id: created.id },
    data: { clientPrintJobId: created.id },
  });
}

/** Automatic re-delivery attempts after `printer_unreachable` (§23.3.8). */
export const MAX_RELAY_AUTO_RETRY = 3;

/** Minimum wait before an automatic re-queue (not every poll). */
export const RELAY_AUTO_RETRY_DELAY_MS = 45_000;

export type RelayAutoRetryCandidate = {
  autoRetryCount: number;
  lastError: string | null;
  nextAutoRetryAt: Date | null;
};

/**
 * Spec §23.3.8: only `printer_unreachable`, scheduled, under the auto-retry cap.
 */
export function shouldAutoRetryPrintJob(
  job: RelayAutoRetryCandidate,
  now: Date = new Date(),
): boolean {
  if (job.autoRetryCount >= MAX_RELAY_AUTO_RETRY) return false;
  if (!isAutoRetryEligibleLastError(job.lastError)) return false;
  if (!job.nextAutoRetryAt) return false;
  return job.nextAutoRetryAt.getTime() <= now.getTime();
}

export type ClaimedRelayPrintJob = {
  id: string;
  clientPrintJobId: string | null;
  type: string;
  payload: Prisma.JsonValue;
  relayDeliverySeq: number;
};

export type RelayPrintAckOutcome = "printed" | typeof PRINT_ERROR_PRINTER_UNREACHABLE | typeof PRINT_ERROR_OUTCOME_UNKNOWN;

/** Desktop 0.2.0 reports per-attempt relay outcome (success or stable failure code). */
export async function applyRelayPrintAck(input: {
  organizationId: string;
  clientPrintJobId: string;
  deliverySeq: number;
  outcome: RelayPrintAckOutcome;
}): Promise<{ ok: true; printJobId: string } | { ok: false; status: number; error: string }> {
  const existing = await prisma.printJob.findFirst({
    where: {
      organizationId: input.organizationId,
      OR: [{ clientPrintJobId: input.clientPrintJobId }, { id: input.clientPrintJobId }],
    },
  });
  if (!existing) return { ok: false, status: 404, error: "Print job not found" };
  if (input.deliverySeq !== existing.relayDeliverySeq) {
    return { ok: false, status: 409, error: "Stale delivery ack" };
  }
  if (existing.status !== "PRINTING" || existing.relayStatus !== "DELIVERED") {
    return { ok: true, printJobId: existing.id };
  }

  if (input.outcome === "printed") {
    await prisma.printJob.updateMany({
      where: {
        id: existing.id,
        organizationId: input.organizationId,
        status: "PRINTING",
        relayStatus: "DELIVERED",
        relayDeliverySeq: input.deliverySeq,
      },
      data: { relayStatus: "PRINTED", status: "PRINTED", lastError: null, nextAutoRetryAt: null },
    });
    return { ok: true, printJobId: existing.id };
  }

  const lastError =
    input.outcome === PRINT_ERROR_PRINTER_UNREACHABLE
      ? PRINT_ERROR_PRINTER_UNREACHABLE
      : PRINT_ERROR_OUTCOME_UNKNOWN;
  const nextAutoRetryAt =
    input.outcome === PRINT_ERROR_PRINTER_UNREACHABLE && existing.autoRetryCount < MAX_RELAY_AUTO_RETRY
      ? new Date(Date.now() + RELAY_AUTO_RETRY_DELAY_MS)
      : null;

  await prisma.printJob.updateMany({
    where: {
      id: existing.id,
      organizationId: input.organizationId,
      status: "PRINTING",
      relayStatus: "DELIVERED",
      relayDeliverySeq: input.deliverySeq,
    },
    data: {
      status: "FAILED",
      relayStatus: null,
      lastError,
      nextAutoRetryAt,
    },
  });
  return { ok: true, printJobId: existing.id };
}

/** Re-queue only scheduled `printer_unreachable` jobs (§23.3.8). */
export async function runScheduledAutoRetries(organizationId: string, relayDeviceId: string) {
  const now = new Date();
  const failed = await prisma.printJob.findMany({
    where: {
      organizationId,
      relayDeviceId,
      status: "FAILED",
      lastError: PRINT_ERROR_PRINTER_UNREACHABLE,
      fnbPrinterId: { not: null },
      autoRetryCount: { lt: MAX_RELAY_AUTO_RETRY },
      nextAutoRetryAt: { lte: now },
    },
    orderBy: { nextAutoRetryAt: "asc" },
    take: 20,
  });
  for (const job of failed) {
    if (!shouldAutoRetryPrintJob(job, now)) continue;
    const payload = job.payload as Record<string, unknown> | null;
    if (!payloadIsRelayPrintable(payload)) continue;
    const updated = await prisma.printJob.updateMany({
      where: {
        id: job.id,
        organizationId,
        status: "FAILED",
        lastError: PRINT_ERROR_PRINTER_UNREACHABLE,
        autoRetryCount: job.autoRetryCount,
      },
      data: {
        status: "QUEUED",
        relayStatus: "PENDING",
        lastError: null,
        nextAutoRetryAt: null,
        relayDeliverySeq: 0,
        autoRetryCount: job.autoRetryCount + 1,
      },
    });
    if (updated.count !== 1) continue;
  }
}

/**
 * Hand off QUEUED+PENDING jobs once. Concurrent polls claim with a conditional update
 * so a DELIVERED/PRINTING job is never returned again. Runs §23.3.8 auto-retry first.
 */
export async function claimQueuedRelayPrintJobs(
  organizationId: string,
  relayDeviceId: string,
): Promise<ClaimedRelayPrintJob[]> {
  await expireStaleRelayPrintJobs(organizationId, relayDeviceId);
  await runScheduledAutoRetries(organizationId, relayDeviceId);
  const jobs = await prisma.printJob.findMany({
    where: {
      organizationId,
      relayDeviceId,
      relayStatus: "PENDING",
      status: "QUEUED",
      fnbPrinterId: { not: null },
    },
    orderBy: { createdAt: "asc" },
    take: 50,
  });
  const claimed: ClaimedRelayPrintJob[] = [];
  const stuckIds: string[] = [];
  for (const job of jobs) {
    const payload = job.payload as Record<string, unknown> | null;
    if (!payloadIsRelayPrintable(payload)) {
      stuckIds.push(job.id);
      continue;
    }
    const updated = await prisma.printJob.updateMany({
      where: {
        id: job.id,
        organizationId,
        status: "QUEUED",
        relayStatus: "PENDING",
        relayDeliverySeq: job.relayDeliverySeq,
      },
      data: {
        status: "PRINTING",
        relayStatus: "DELIVERED",
        relayDeliverySeq: job.relayDeliverySeq + 1,
      },
    });
    if (updated.count === 1) {
      claimed.push({
        id: job.id,
        clientPrintJobId: job.clientPrintJobId,
        type: job.type,
        payload: job.payload,
        relayDeliverySeq: job.relayDeliverySeq + 1,
      });
    }
  }
  if (stuckIds.length > 0) {
    await prisma.printJob.updateMany({
      where: {
        id: { in: stuckIds },
        organizationId,
        status: "QUEUED",
        relayStatus: "PENDING",
      },
      data: {
        status: "FAILED",
        relayStatus: null,
        lastError: "Missing relay payload",
      },
    });
  }
  return claimed;
}

export async function expireStaleRelayPrintJobs(organizationId: string, relayDeviceId?: string) {
  const cutoff = new Date(Date.now() - RELAY_PRINT_OUTCOME_TIMEOUT_MS);
  await prisma.printJob.updateMany({
    where: {
      organizationId,
      status: "PRINTING",
      relayStatus: "DELIVERED",
      updatedAt: { lt: cutoff },
      ...(relayDeviceId ? { relayDeviceId } : {}),
    },
    data: {
      status: "FAILED",
      lastError: PRINT_ERROR_OUTCOME_UNKNOWN,
      nextAutoRetryAt: null,
    },
  });
}

export async function requeuePrintJobForRelay(organizationId: string, jobId: string) {
  const existing = await prisma.printJob.findFirst({
    where: { id: jobId, organizationId },
  });
  if (!existing) return null;
  if (existing.status === "PRINTED") {
    return { error: "ALREADY_PRINTED" as const };
  }
  if (existing.status === "PRINTING") {
    return { error: "PRINTING" as const };
  }
  let payload = existing.payload as Record<string, unknown> | null;
  if (!payloadIsRelayPrintable(payload)) {
    const rebuilt = await rebuildRelayPayloadForJob(organizationId, existing);
    if (!rebuilt) {
      return { error: "NOT_PRINTABLE" as const };
    }
    payload = rebuilt;
    await prisma.printJob.update({
      where: { id: existing.id },
      data: { payload: rebuilt as Prisma.InputJsonValue },
    });
  }
  const printer = existing.fnbPrinterId
    ? await prisma.fnbPrinter.findFirst({
        where: { id: existing.fnbPrinterId, organizationId },
      })
    : null;
  const relayDeviceId = existing.relayDeviceId ?? printer?.printRelayDeviceId ?? null;
  const hasRelay = Boolean(existing.fnbPrinterId && relayDeviceId && payloadIsRelayPrintable(payload));
  const job = await prisma.printJob.update({
    where: { id: existing.id },
    data: {
      status: hasRelay ? "QUEUED" : "FAILED",
      relayStatus: hasRelay ? "PENDING" : null,
      relayDeviceId: hasRelay ? relayDeviceId : existing.relayDeviceId,
      lastError: hasRelay ? null : existing.lastError ?? "Printer relay not configured",
      nextAutoRetryAt: null,
      attempts: existing.attempts + 1,
      payload: payload as Prisma.InputJsonValue,
    },
    include: {
      ticket: { include: { table: true, outlet: true } },
      printer: true,
    },
  });
  return { job };
}

export async function createPrintJobWithRelay(input: {
  organizationId: string;
  ticketId: string;
  type: string;
  meta: Record<string, unknown>;
  payloadB64: string;
  printerId: string;
  fnbPrinterId: string;
  relayDeviceId: string | null;
  clientOpId?: string | null;
  kitchenRenderV1?: KitchenRenderV1;
  precheckRenderV1?: PrecheckRenderV1;
}): Promise<Prisma.PrintJobGetPayload<{ include: { ticket: true } }>> {
  const structured = Boolean(input.kitchenRenderV1 || input.precheckRenderV1);
  const hasRelay = Boolean(input.relayDeviceId && (input.payloadB64 || structured));
  const status = hasRelay ? "QUEUED" : "FAILED";
  const created = await prisma.printJob.create({
    data: {
      organizationId: input.organizationId,
      ticketId: input.ticketId,
      type: input.type,
      status,
      fnbPrinterId: input.fnbPrinterId,
      relayDeviceId: hasRelay ? input.relayDeviceId : null,
      relayStatus: hasRelay ? "PENDING" : null,
      lastError: hasRelay ? null : "Printer relay not configured",
      clientOpId: input.clientOpId ?? null,
      clientPrintJobId: null,
      payload: mergeRelayPayload(input.meta, input.payloadB64, input.printerId, {
        kitchenRenderV1: input.kitchenRenderV1,
        precheckRenderV1: input.precheckRenderV1,
      }) as Prisma.InputJsonValue,
    },
    include: { ticket: true },
  });
  return prisma.printJob.update({
    where: { id: created.id },
    data: { clientPrintJobId: created.id },
    include: { ticket: true },
  });
}
