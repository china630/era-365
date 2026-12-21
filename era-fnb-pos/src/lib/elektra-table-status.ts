export type ElektraTableTone = "free" | "order" | "precheck" | "awaiting" | "reserved";

export function elektraTableTone(input: {
  status: string;
  ticketStatus?: string | null;
  precheck?: boolean | null;
  currentTicketId?: string | null;
}): ElektraTableTone {
  if (input.status === "RESERVED") return "reserved";
  if (input.status === "DIRTY" || input.ticketStatus === "HELD") return "awaiting";
  if (input.precheck) return "precheck";
  if (input.currentTicketId || input.status === "OCCUPIED") return "order";
  return "free";
}

export function elapsedMinutes(openedAt: string | null | undefined, nowMs = Date.now()): number {
  if (!openedAt) return 0;
  const start = Date.parse(openedAt);
  if (!Number.isFinite(start)) return 0;
  return Math.max(0, Math.round((nowMs - start) / 60000));
}
