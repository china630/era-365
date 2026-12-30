import { ManagerPinError } from "@/lib/services/ticket-payment-route-error";
import { recordFbAudit } from "@/lib/satellite-audit";

type PinHttpRes = { status: (n: number) => unknown };

export function managerPinHttpStatus(code: string): number {
  if (code === "PIN_LOCKED") return 429;
  if (code === "INVALID_MANAGER_PIN" || code === "MANAGER_PIN_REQUIRED") return 401;
  return 400;
}

export async function sendManagerPinJson(
  httpRes: PinHttpRes,
  sendJson: (res: PinHttpRes, body: unknown, status?: number) => unknown,
  err: ManagerPinError,
  audit?: { userId?: string | null; ticketId?: string; operation?: string },
): Promise<unknown> {
  if (audit) {
    await recordFbAudit(
      { userId: audit.userId ?? undefined },
      "FnbManagerPin",
      audit.ticketId ?? "unknown",
      "PIN_FAIL",
      {
        operation: audit.operation ?? null,
        code: err.code,
      },
    ).catch(() => undefined);
  }
  return sendJson(httpRes, { error: err.message, code: err.code }, managerPinHttpStatus(err.code));
}

export function isManagerPinError(err: unknown): err is ManagerPinError {
  return err instanceof ManagerPinError;
}