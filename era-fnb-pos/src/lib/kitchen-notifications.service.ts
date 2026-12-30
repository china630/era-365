import { prisma } from "@/lib/prisma";

export async function notifyLineReady(input: {
  organizationId: string;
  outletId: string;
  ticketId: string;
  lineId: string;
  description: string;
  qty: number;
  tableCode: string | null;
  waiterLabel: string | null;
  recipientStaffRosterId?: string | null;
}) {
  const existing = await prisma.fnbWaiterNotification.findFirst({
    where: { organizationId: input.organizationId, lineId: input.lineId, kind: "LINE_READY" },
  });
  if (existing) return existing;
  return prisma.fnbWaiterNotification.create({
    data: {
      organizationId: input.organizationId,
      outletId: input.outletId,
      ticketId: input.ticketId,
      lineId: input.lineId,
      kind: "LINE_READY",
      recipientStaffRosterId: input.recipientStaffRosterId ?? null,
      payload: {
        description: input.description,
        qty: input.qty,
        table: input.tableCode,
        waiterLabel: input.waiterLabel,
      },
    },
  });
}

/** Migrate legacy KITCHEN_READY print jobs into notifications (spec §23.3.10). */
export async function backfillKitchenReadyPrintJobs(organizationId: string) {
  const legacy = await prisma.printJob.findMany({
    where: { organizationId, type: "KITCHEN_READY", status: "QUEUED" },
    take: 200,
  });
  for (const job of legacy) {
    const payload = (job.payload ?? {}) as Record<string, unknown>;
    const lineId = typeof payload.lineId === "string" ? payload.lineId : null;
    if (!lineId) continue;
    const line = await prisma.ticketLine.findFirst({
      where: { id: lineId, organizationId },
      include: { ticket: { include: { table: true } } },
    });
    if (!line?.ticket) continue;
    await notifyLineReady({
      organizationId,
      outletId: line.ticket.outletId,
      ticketId: line.ticketId,
      lineId: line.id,
      description: line.description,
      qty: line.qty,
      tableCode: line.ticket.table?.code ?? null,
      waiterLabel: line.ticket.waiterLabel,
      recipientStaffRosterId: line.ticket.waiterStaffRosterId,
    });
    await prisma.printJob.update({
      where: { id: job.id },
      data: { status: "PRINTED", lastError: "migrated_to_waiter_notification" },
    });
  }
}