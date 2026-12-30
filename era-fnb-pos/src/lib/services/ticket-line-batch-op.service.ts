import type { TicketLineOp } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recalculateTicketTotals, voidTicketIfNoLiveLines } from "@/lib/ticket-helpers";
import { verifyManagerPin } from "@/lib/services/ticket-payments.service";
import { isBillableTicketLine } from "@/lib/ticket-line-billing";
import { findTicketById, listTicketLines } from "@/lib/ticket.service";
import { TicketLineOpError } from "@/lib/services/ticket-line-op.service";

export type BatchLineOpItem = {
  lineId: string;
  op: "VOID" | "IKRAM" | "ZAY";
  reasonId?: string;
};

export async function applyTicketLineOpsBatch(
  ticketId: string,
  organizationId: string,
  actorStaffCode: string,
  items: BatchLineOpItem[],
  managerPin?: string,
) {
  if (items.length === 0) {
    throw new TicketLineOpError("No lines", 400, "EMPTY_BATCH");
  }

  const ticket = await findTicketById(ticketId);
  if (!ticket || ticket.organizationId !== organizationId) {
    throw new TicketLineOpError("Ticket not found", 404, "NOT_FOUND");
  }
  if (!["OPEN", "HELD"].includes(ticket.status)) {
    throw new TicketLineOpError("Ticket is not open", 400, "TICKET_CLOSED");
  }

  const needsPin = items.some((item) => item.op === "IKRAM" || item.op === "ZAY");
  if (needsPin) {
    await verifyManagerPin(organizationId, managerPin);
  }

  await prisma.$transaction(async (tx) => {
    for (const item of items) {
      const line = await tx.ticketLine.findFirst({
        where: { id: item.lineId, ticketId, organizationId },
      });
      if (!line || line.kitchenStatus === "VOID") {
        throw new TicketLineOpError("Line not found", 404, "LINE_NOT_FOUND");
      }

      let reason: {
        id: string;
        kind: string;
        requiresManager: boolean;
        labelEn: string;
      } | null = null;

      if (item.reasonId?.trim()) {
        reason = await tx.lineOpReason.findFirst({
          where: {
            id: item.reasonId.trim(),
            organizationId,
            active: true,
            OR: [{ outletId: null }, { outletId: ticket.outletId }],
          },
          select: {
            id: true,
            kind: true,
            requiresManager: true,
            labelEn: true,
          },
        });
        if (!reason) {
          throw new TicketLineOpError("Reason not found", 404, "REASON_NOT_FOUND");
        }
        if (reason.kind !== item.op && reason.kind !== "ANY") {
          throw new TicketLineOpError("Reason kind mismatch", 400, "REASON_KIND");
        }
        if (reason.requiresManager) {
          await verifyManagerPin(organizationId, managerPin);
        }
      }

      const op = item.op as TicketLineOp;
      const now = new Date();
      const update: {
        lineOp: TicketLineOp;
        lineOpReasonId: string | null;
        lineOpBy: string;
        lineOpAt: Date;
        kitchenStatus?: "VOID";
        notes?: string;
        priceOverrideBy?: string;
      } = {
        lineOp: op,
        lineOpReasonId: reason?.id ?? null,
        lineOpBy: actorStaffCode,
        lineOpAt: now,
      };

      if (op === "VOID") {
        update.kitchenStatus = "VOID";
        if (reason?.labelEn) update.notes = reason.labelEn;
      }
      if (op === "IKRAM" || op === "ZAY") {
        update.priceOverrideBy = actorStaffCode;
      }

      await tx.ticketLine.update({
        where: { id: item.lineId },
        data: update,
      });
    }
  });

  await recalculateTicketTotals(ticketId);
  const lines = await listTicketLines(ticketId);
  const liveCount = lines.filter((l) => isBillableTicketLine(l)).length;
  if (liveCount === 0) {
    await voidTicketIfNoLiveLines(ticketId);
  }

  return { ticketId, count: items.length, lines, ...(liveCount === 0 ? { ticketVoided: true } : {}) };
}