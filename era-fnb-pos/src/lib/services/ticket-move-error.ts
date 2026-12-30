import { Prisma } from "@prisma/client";

export class TicketMoveError extends Error {
  readonly httpStatus: number;
  readonly code: string;

  constructor(message: string, httpStatus: number, code: string) {
    super(message);
    this.name = "TicketMoveError";
    this.httpStatus = httpStatus;
    this.code = code;
  }
}

const MESSAGE_TO_CODE: Record<string, { code: string; status: number }> = {
  "No lines selected": { code: "EMPTY_MOVE", status: 400 },
  "Ticket not found": { code: "NOT_FOUND", status: 404 },
  "Source ticket is not open": { code: "TICKET_CLOSED", status: 400 },
  "Target required": { code: "TARGET_REQUIRED", status: 400 },
  "Cannot move to the same check": { code: "SAME_TICKET", status: 400 },
  "Target ticket is not open": { code: "TARGET_CLOSED", status: 400 },
  "Tickets must be on the same outlet": { code: "OUTLET_MISMATCH", status: 400 },
  "Line not found": { code: "LINE_NOT_FOUND", status: 404 },
  "Table not found": { code: "TABLE_NOT_FOUND", status: 404 },
};

export function asTicketMoveError(err: unknown): TicketMoveError {
  if (err instanceof TicketMoveError) return err;
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2025") {
      return new TicketMoveError("Ticket or line not found", 404, "NOT_FOUND");
    }
  }
  const message = err instanceof Error ? err.message : "Move failed";
  const mapped = MESSAGE_TO_CODE[message];
  if (mapped) {
    return new TicketMoveError(message, mapped.status, mapped.code);
  }
  return new TicketMoveError("Move failed", 400, "MOVE_FAILED");
}