export class TicketOutletTransferError extends Error {
  readonly httpStatus: number;
  readonly code: string;

  constructor(message: string, httpStatus: number, code: string) {
    super(message);
    this.name = "TicketOutletTransferError";
    this.httpStatus = httpStatus;
    this.code = code;
  }
}

export function asTicketOutletTransferError(err: unknown): TicketOutletTransferError {
  if (err instanceof TicketOutletTransferError) return err;
  if (err instanceof Error) {
    return new TicketOutletTransferError(err.message, 500, "TRANSFER_FAILED");
  }
  return new TicketOutletTransferError("Transfer failed", 500, "TRANSFER_FAILED");
}