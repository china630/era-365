import { FnbApiError } from "@/lib/api/client";

/** Client-side mirror of server manager-pin-http status codes (no session side effects). */
export function isManagerPinFailureCode(code: string | undefined): boolean {
  return code === "INVALID_MANAGER_PIN" || code === "PIN_LOCKED" || code === "MANAGER_PIN_REQUIRED";
}

export function apiErrorCode(err: unknown): string | undefined {
  if (err instanceof FnbApiError) return err.body.code;
  return (err as { code?: string }).code;
}

export function isInvalidManagerPinError(err: unknown): boolean {
  return apiErrorCode(err) === "INVALID_MANAGER_PIN";
}

export function isManagerConfirmationRequiredError(err: unknown): boolean {
  return apiErrorCode(err) === "MANAGER_CONFIRMATION_REQUIRED";
}

/** Re-throw pin errors for ManagerPinModal; never treat as staff session loss. */
export function rethrowManagerPinError(err: unknown): never {
  const code = apiErrorCode(err);
  if (code === "INVALID_MANAGER_PIN" || code === "PIN_LOCKED") {
    throw Object.assign(err instanceof Error ? err : new Error("pin"), { code });
  }
  throw err;
}