export class TicketPaymentRouteError extends Error {
  readonly httpStatus: number;
  readonly code: string;

  constructor(message: string, httpStatus: number, code: string) {
    super(message);
    this.name = "TicketPaymentRouteError";
    this.httpStatus = httpStatus;
    this.code = code;
  }
}

export class ManagerPinError extends Error {
  readonly code:
    | "MANAGER_PIN_REQUIRED"
    | "MANAGER_CARD_REQUIRED"
    | "INVALID_MANAGER_PIN"
    | "PIN_LOCKED";

  constructor(
    code: "MANAGER_PIN_REQUIRED" | "MANAGER_CARD_REQUIRED" | "INVALID_MANAGER_PIN" | "PIN_LOCKED",
  ) {
    super(
      code === "MANAGER_PIN_REQUIRED"
        ? "Manager PIN required"
        : code === "MANAGER_CARD_REQUIRED"
          ? "Manager card required"
          : code === "PIN_LOCKED"
            ? "PIN locked"
            : "Invalid manager PIN",
    );
    this.name = "ManagerPinError";
    this.code = code;
  }
}