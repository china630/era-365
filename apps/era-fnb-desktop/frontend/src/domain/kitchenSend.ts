import type { FloorView, TicketLine } from "../bindings/types";

/** Lines the user can send now (excludes course 0 «Sonra göndər» holds). */
export function lineSendableNow(line: TicketLine): boolean {
  return line.kitchenStatus === "NEW" && line.courseNumber !== 0;
}

export function ticketHasSendableUnsent(floor: FloorView | null, ticketId: string): boolean {
  if (!floor || !ticketId) return false;
  const ticket = floor.tickets.find((row) => row.id === ticketId);
  if (!ticket) return false;
  return ticket.lines.some(lineSendableNow);
}