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

const MAX_AUTO_RETRY = 3;

/**
 * Spec §23.3.8: retry up to 3 times for printer-not-responding.
 * Unknown outcome (`print_outcome_unknown`, timeout) must not auto-retry.
 * Used by {@link runScheduledAutoRetries} on relay poll (§23.3.8).
 */
export function shouldAutoRetryPrintJob(attempts: number, lastError: string | null): boolean {
  if (attempts >= MAX_AUTO_RETRY) return false;
  if (!lastError) return false;
  if (/unknown|timeout|print_outcome_unknown/i.test(lastError)) return false;
  return true;
}

export type ClaimedRelayPrintJob = {
  id: string;
  clientPrintJobId: string | null;
  type: string;
  payload: Prisma.JsonValue;
};

/** Re-queue eligible FAILED jobs (up to 3 attempts). Skips `print_outcome_unknown`. */
export async function runScheduledAutoRetries(organizationId: string, relayDeviceId: string) {
  const failed = await prisma.printJob.findMany({
    where: {
      organizationId,
      relayDeviceId,
      status: "FAILED",
      fnbPrinterId: { not: null },
    },
    orderBy: { updatedAt: "asc" },
    take: 30,
  });
  for (const job of failed) {
    if (!shouldAutoRetryPrintJob(job.attempts, job.lastError)) continue;
    let payload = job.payload as Record<string, unknown> | null;
    if (!payloadIsRelayPrintable(payload)) {
      const rebuilt = await rebuildRelayPayloadForJob(organizationId, job);
      if (!rebuilt) continue;
      payload = rebuilt;
    }
    const printer = job.fnbPrinterId
      ? await prisma.fnbPrinter.findFirst({
          where: { id: job.fnbPrinterId, organizationId },
        })
      : null;
    const relay = job.relayDeviceId ?? printer?.printRelayDeviceId ?? null;
    if (!relay || !payloadIsRelayPrintable(payload)) continue;
    const updated = await prisma.printJob.updateMany({
      where: { id: job.id, organizationId, status: "FAILED" },
      data: {
        status: "QUEUED",
        relayStatus: "PENDING",
        relayDeviceId: relay,
        lastError: null,
        attempts: job.attempts + 1,
        payload: payload as Prisma.InputJsonValue,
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
      },
      data: { status: "PRINTING", relayStatus: "DELIVERED" },
    });
    if (updated.count === 1) {
      claimed.push({
        id: job.id,
        clientPrintJobId: job.clientPrintJobId,
        type: job.type,
        payload: job.payload,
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
      lastError: "print_outcome_unknown",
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
