import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { mergeRelayPayload } from "@/lib/relay-print-payload";

export async function createRelayJobInTx(
  tx: Prisma.TransactionClient,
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
  },
) {
  const hasRelay = Boolean(input.relayDeviceId && input.payloadB64);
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
      payload: {
        ...input.meta,
        payloadB64: input.payloadB64,
        printerId: input.printerId,
      },
    },
  });
  await tx.printJob.update({
    where: { id: created.id },
    data: { clientPrintJobId: created.id },
  });
}

const MAX_AUTO_RETRY = 3;

export async function requeuePrintJobForRelay(organizationId: string, jobId: string) {
  const existing = await prisma.printJob.findFirst({
    where: { id: jobId, organizationId },
  });
  if (!existing) return null;
  if (existing.status === "PRINTED") {
    return { error: "ALREADY_PRINTED" as const };
  }
  const payload = existing.payload as Record<string, unknown> | null;
  const hasRelayPayload =
    payload &&
    typeof payload.payloadB64 === "string" &&
    payload.payloadB64.length > 0 &&
    typeof payload.printerId === "string" &&
    payload.printerId.length > 0;
  if (!hasRelayPayload) {
    return { error: "NOT_PRINTABLE" as const };
  }
  const hasRelay = Boolean(existing.fnbPrinterId && existing.relayDeviceId);
  const job = await prisma.printJob.update({
    where: { id: existing.id },
    data: {
      status: hasRelay ? "QUEUED" : "FAILED",
      relayStatus: hasRelay ? "PENDING" : null,
      lastError: hasRelay ? null : existing.lastError ?? "Printer relay not configured",
      attempts: existing.attempts + 1,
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
}): Promise<Prisma.PrintJobGetPayload<{ include: { ticket: true } }>> {
  const hasRelay = Boolean(input.relayDeviceId && input.payloadB64);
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
      payload: mergeRelayPayload(input.meta, input.payloadB64, input.printerId) as Prisma.InputJsonValue,
    },
    include: { ticket: true },
  });
  return prisma.printJob.update({
    where: { id: created.id },
    data: { clientPrintJobId: created.id },
    include: { ticket: true },
  });
}

export function shouldAutoRetryPrintJob(attempts: number, lastError: string | null): boolean {
  if (attempts >= MAX_AUTO_RETRY) return false;
  if (!lastError) return false;
  if (/unknown|timeout/i.test(lastError)) return false;
  return true;
}