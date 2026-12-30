import { prisma } from "@/lib/prisma";
import type { PrismaTx } from "@/lib/prisma-tx";
import {
  closeEmptySourceTicketInTx,
  recalculateTicketTotals,
} from "@/lib/ticket-helpers";
import { asTicketMoveError, TicketMoveError } from "@/lib/services/ticket-move-error";

/**
 * Merge source ticket lines into target; source marked merged and closed (stub F3).
 */
export async function mergeTicketsIntoTarget(
  organizationId: string,
  targetTicketId: string,
  sourceTicketId: string,
  existingTx?: PrismaTx,
) {
  if (targetTicketId === sourceTicketId) {
    throw new TicketMoveError("Cannot merge ticket into itself", 400, "SAME_TICKET");
  }
  const run = async (tx: PrismaTx) => {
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
    if (!target || !source) throw new TicketMoveError("Ticket not found", 404, "NOT_FOUND");
    if (!["OPEN", "HELD"].includes(target.status) || !["OPEN", "HELD"].includes(source.status)) {
      throw new TicketMoveError("Both tickets must be open", 400, "TICKET_CLOSED");
    }
    if (target.outletId !== source.outletId) {
      throw new TicketMoveError("Tickets must be on the same outlet", 400, "OUTLET_MISMATCH");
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
    await recalculateTicketTotals(targetTicketId, tx as import("@/lib/prisma-tx").TicketTotalsDb);
    return { targetTicketId, sourceTicketId, linesMoved: source.lines.length };
  };
  if (existingTx) return run(existingTx);
  return prisma.$transaction(run);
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
  if (!table) throw new TicketMoveError("Table not found", 404, "TABLE_NOT_FOUND");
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
  if (lineIds.length === 0) throw new TicketMoveError("No lines selected", 400, "EMPTY_MOVE");
  try {
    return await prisma.$transaction(async (tx) => {
      const source = await tx.ticket.findFirst({
        where: { id: sourceTicketId, organizationId },
      });
      if (!source) throw new TicketMoveError("Ticket not found", 404, "NOT_FOUND");
      if (!["OPEN", "HELD"].includes(source.status)) {
        throw new TicketMoveError("Source ticket is not open", 400, "TICKET_CLOSED");
      }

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
      if (!targetTicketId) throw new TicketMoveError("Target required", 400, "TARGET_REQUIRED");

      if (targetTicketId === sourceTicketId) {
        throw new TicketMoveError("Cannot move to the same check", 400, "SAME_TICKET");
      }

      const targetTicket = await tx.ticket.findFirst({
        where: { id: targetTicketId, organizationId },
      });
      if (!targetTicket || !["OPEN", "HELD"].includes(targetTicket.status)) {
        throw new TicketMoveError("Target ticket is not open", 400, "TARGET_CLOSED");
      }
      if (source.outletId !== targetTicket.outletId) {
        throw new TicketMoveError("Tickets must be on the same outlet", 400, "OUTLET_MISMATCH");
      }

      for (const lineId of lineIds) {
        const line = await tx.ticketLine.findFirst({
          where: { id: lineId, ticketId: sourceTicketId, organizationId },
        });
        if (!line) throw new TicketMoveError("Line not found", 404, "LINE_NOT_FOUND");
        await tx.ticketLine.update({
          where: { id: lineId },
          data: { ticketId: targetTicketId, movedFromTicketId: sourceTicketId },
        });
      }

      await recalculateTicketTotals(sourceTicketId, tx as import("@/lib/prisma-tx").TicketTotalsDb);
      await recalculateTicketTotals(targetTicketId, tx as import("@/lib/prisma-tx").TicketTotalsDb);
      const sourceClosed = await closeEmptySourceTicketInTx(
        tx as import("@/lib/prisma-tx").TicketCloseTx,
        organizationId,
        sourceTicketId,
      );
      return {
        sourceTicketId,
        targetTicketId,
        lineIds,
        count: lineIds.length,
        sourceClosedEmpty: sourceClosed,
      };
    });
  } catch (err) {
    throw asTicketMoveError(err);
  }
}

export async function moveTicketLineToTicket(
  organizationId: string,
  sourceTicketId: string,
  lineId: string,
  targetTicketId: string,
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const line = await tx.ticketLine.findFirst({
        where: { id: lineId, ticketId: sourceTicketId, organizationId },
      });
      if (!line) throw new TicketMoveError("Line not found", 404, "LINE_NOT_FOUND");
      const [source, target] = await Promise.all([
        tx.ticket.findFirst({ where: { id: sourceTicketId, organizationId } }),
        tx.ticket.findFirst({ where: { id: targetTicketId, organizationId } }),
      ]);
      if (!source || !target) throw new TicketMoveError("Ticket not found", 404, "NOT_FOUND");
      if (!["OPEN", "HELD"].includes(source.status) || !["OPEN", "HELD"].includes(target.status)) {
        throw new TicketMoveError("Both tickets must be open", 400, "TICKET_CLOSED");
      }
      if (source.outletId !== target.outletId) {
        throw new TicketMoveError("Tickets must be on the same outlet", 400, "OUTLET_MISMATCH");
      }
      await tx.ticketLine.update({
        where: { id: lineId },
        data: { ticketId: targetTicketId, movedFromTicketId: sourceTicketId },
      });
      await recalculateTicketTotals(sourceTicketId, tx as import("@/lib/prisma-tx").TicketTotalsDb);
      await recalculateTicketTotals(targetTicketId, tx as import("@/lib/prisma-tx").TicketTotalsDb);
      const sourceClosed = await closeEmptySourceTicketInTx(
        tx as import("@/lib/prisma-tx").TicketCloseTx,
        organizationId,
        sourceTicketId,
      );
      return { lineId, sourceTicketId, targetTicketId, sourceClosedEmpty: sourceClosed };
    });
  } catch (err) {
    throw asTicketMoveError(err);
  }
}