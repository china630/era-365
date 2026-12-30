import { prisma } from "@/lib/prisma";
import { recalculateTicketTotals } from "@/lib/ticket-helpers";

/**
 * Merge source ticket lines into target; source marked merged and closed (stub F3).
 */
export async function mergeTicketsIntoTarget(
  organizationId: string,
  targetTicketId: string,
  sourceTicketId: string,
) {
  if (targetTicketId === sourceTicketId) {
    throw new Error("Cannot merge ticket into itself");
  }
  return prisma.$transaction(async (tx) => {
    const [target, source] = await Promise.all([
      tx.ticket.findFirst({
        where: { id: targetTicketId, organizationId },
        include: { lines: true },
      }),
      tx.ticket.findFirst({
        where: { id: sourceTicketId, organizationId },
        include: { lines: true },
      }),
    ]);
    if (!target || !source) throw new Error("Ticket not found");
    if (!["OPEN", "HELD"].includes(target.status) || !["OPEN", "HELD"].includes(source.status)) {
      throw new Error("Both tickets must be open");
    }
    if (target.outletId !== source.outletId) {
      throw new Error("Tickets must be on the same outlet");
    }
    await tx.ticketLine.updateMany({
      where: { ticketId: sourceTicketId, organizationId },
      data: { ticketId: targetTicketId, movedFromTicketId: sourceTicketId },
    });
    await tx.ticket.update({
      where: { id: sourceTicketId },
      data: {
        status: "CLOSED",
        mergedIntoTicketId: targetTicketId,
        closedAt: new Date(),
      },
    });
    await recalculateTicketTotals(targetTicketId);
    return { targetTicketId, sourceTicketId, linesMoved: source.lines.length };
  });
}

export async function ensureOpenTicketOnFreeTable(
  organizationId: string,
  outletId: string,
  tableId: string,
  waiterLabel: string | null | undefined,
  tx: Pick<typeof prisma, "posTable" | "ticket"> = prisma,
): Promise<string> {
  const table = await tx.posTable.findFirst({
    where: { id: tableId, organizationId, outletId },
  });
  if (!table) throw new Error("Table not found");
  if (table.currentTicketId) {
    const existing = await tx.ticket.findFirst({
      where: {
        id: table.currentTicketId,
        organizationId,
        status: { in: ["OPEN", "HELD"] },
      },
    });
    if (existing) return existing.id;
  }
  const label = waiterLabel?.trim() || null;
  const ticket = await tx.ticket.create({
    data: {
      organizationId,
      outletId,
      tableId,
      covers: 1,
      subtotalAzn: 0,
      totalAzn: 0,
      openedByName: label,
      waiterLabel: label,
    },
  });
  await tx.posTable.update({
    where: { id: tableId },
    data: { status: "OCCUPIED", currentTicketId: ticket.id },
  });
  return ticket.id;
}

export async function moveTicketLinesBatch(
  organizationId: string,
  sourceTicketId: string,
  lineIds: string[],
  target: { targetTicketId?: string; targetTableId?: string },
  waiterLabel?: string | null,
) {
  if (lineIds.length === 0) throw new Error("No lines selected");
  return prisma.$transaction(async (tx) => {
    const source = await tx.ticket.findFirst({
      where: { id: sourceTicketId, organizationId },
    });
    if (!source) throw new Error("Ticket not found");
    if (!["OPEN", "HELD"].includes(source.status)) throw new Error("Source ticket is not open");

    let targetTicketId = target.targetTicketId?.trim();
    if (!targetTicketId && target.targetTableId) {
      targetTicketId = await ensureOpenTicketOnFreeTable(
        organizationId,
        source.outletId,
        target.targetTableId,
        waiterLabel,
        tx as Pick<typeof prisma, "posTable" | "ticket">,
      );
    }
    if (!targetTicketId) throw new Error("Target required");

    if (targetTicketId === sourceTicketId) throw new Error("Cannot move to the same check");

    const targetTicket = await tx.ticket.findFirst({
      where: { id: targetTicketId, organizationId },
    });
    if (!targetTicket || !["OPEN", "HELD"].includes(targetTicket.status)) {
      throw new Error("Target ticket is not open");
    }
    if (source.outletId !== targetTicket.outletId) {
      throw new Error("Tickets must be on the same outlet");
    }

    for (const lineId of lineIds) {
      const line = await tx.ticketLine.findFirst({
        where: { id: lineId, ticketId: sourceTicketId, organizationId },
      });
      if (!line) throw new Error("Line not found");
      await tx.ticketLine.update({
        where: { id: lineId },
        data: { ticketId: targetTicketId, movedFromTicketId: sourceTicketId },
      });
    }

    await recalculateTicketTotals(sourceTicketId);
    await recalculateTicketTotals(targetTicketId);
    return { sourceTicketId, targetTicketId, lineIds, count: lineIds.length };
  });
}

export async function moveTicketLineToTicket(
  organizationId: string,
  sourceTicketId: string,
  lineId: string,
  targetTicketId: string,
) {
  return prisma.$transaction(async (tx) => {
    const line = await tx.ticketLine.findFirst({
      where: { id: lineId, ticketId: sourceTicketId, organizationId },
    });
    if (!line) throw new Error("Line not found");
    const [source, target] = await Promise.all([
      tx.ticket.findFirst({ where: { id: sourceTicketId, organizationId } }),
      tx.ticket.findFirst({ where: { id: targetTicketId, organizationId } }),
    ]);
    if (!source || !target) throw new Error("Ticket not found");
    if (!["OPEN", "HELD"].includes(source.status) || !["OPEN", "HELD"].includes(target.status)) {
      throw new Error("Both tickets must be open");
    }
    if (source.outletId !== target.outletId) {
      throw new Error("Tickets must be on the same outlet");
    }
    await tx.ticketLine.update({
      where: { id: lineId },
      data: { ticketId: targetTicketId, movedFromTicketId: sourceTicketId },
    });
    await recalculateTicketTotals(sourceTicketId);
    await recalculateTicketTotals(targetTicketId);
    return { lineId, sourceTicketId, targetTicketId };
  });
}