import type { Ticket } from "@prisma/client";

export function ticketOutletMatches(
  ticket: Pick<Ticket, "outletId">,
  sessionOutletId: string | null | undefined,
): boolean {
  const outletId = sessionOutletId?.trim();
  if (!outletId) return false;
  return ticket.outletId === outletId;
}