import { listTicketLines } from "@/lib/ticket.service";
import type { Ticket } from "@prisma/client";

export async function buildManagerRequestSnapshot(ticket: Ticket) {
  const lines = await listTicketLines(ticket.id);
  return {
    ticketId: ticket.id,
    ticketStatus: ticket.status,
    ticketTotalAzn: Number(ticket.totalAzn),
    discountPercent: Number(ticket.discountPercent ?? 0),
    discountAzn: Number(ticket.discountAzn ?? 0),
    tableId: ticket.tableId,
    lines: lines.map((line) => ({
      id: line.id,
      description: line.description,
      qty: line.qty,
      kitchenStatus: line.kitchenStatus,
      unitPriceAzn: Number(line.unitPriceAzn),
      lineOp: line.lineOp,
    })),
  };
}