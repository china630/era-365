import { StaffCredentialSyncError } from "./provision-orchestrator-staff";
import {
  MANAGER_PASSWORD_WEAK_MESSAGE,
  STAFF_CREDENTIAL_ERROR_CODE,
  type StaffCredentialErrorCode,
} from "./staff-credential-policy";
import { MANAGER_PROMOTION_PASSWORD_REQUIRED_MESSAGE } from "./staff-credential-class";

export type SatelliteRouteErrorResult = {
  status: number;
  body: Record<string, unknown>;
};

function errorMeta(err: unknown): {
  status?: number;
  code?: string;
  message: string;
  name?: string;
} {
  if (!(err instanceof Error)) {
    return { message: typeof err === "string" ? err : "Internal error" };
  }
  const record = err as Error & { status?: unknown; code?: unknown };
  return {
    message: err.message,
    name: err.name,
    status:
      typeof record.status === "number" && Number.isFinite(record.status)
        ? record.status
        : undefined,
    code: typeof record.code === "string" ? record.code : undefined,
  };
}

function staffCredentialCodeFromMessage(message: string): StaffCredentialErrorCode | null {
  if (message === MANAGER_PROMOTION_PASSWORD_REQUIRED_MESSAGE) {
    return STAFF_CREDENTIAL_ERROR_CODE.MANAGER_PROMOTION_PASSWORD_REQUIRED;
  }
  if (
    message === MANAGER_PASSWORD_WEAK_MESSAGE ||
    message.includes("Complex password required") ||
    message.includes("complex password") ||
    message.includes("4–8 digit PIN") ||
    message.includes("4-8 digit PIN")
  ) {
    return STAFF_CREDENTIAL_ERROR_CODE.MANAGER_PASSWORD_WEAK;
  }
  return null;
}

function parseOrchestratorValidationFromSyncMessage(
  message: string,
): SatelliteRouteErrorResult | null {
  const trimmed = message.trim();
  if (!trimmed) return null;
  try {
    const json = JSON.parse(trimmed) as { message?: unknown; statusCode?: number };
    const parts = Array.isArray(json.message)
      ? json.message.filter((m): m is string => typeof m === "string")
      : typeof json.message === "string"
        ? [json.message]
        : [];
    const text = parts.join(" ").trim();
    const code = staffCredentialCodeFromMessage(text);
    if (!code) return null;
    return {
      status: 400,
      body: { error: text || MANAGER_PASSWORD_WEAK_MESSAGE, code },
    };
  } catch {
    const code = staffCredentialCodeFromMessage(trimmed);
    if (!code) return null;
    return { status: 400, body: { error: trimmed, code } };
  }
}

/** Maps staff-credential validation / promotion errors to HTTP 400 with stable `code`. */
export function describeStaffCredentialRouteError(
  err: unknown,
): SatelliteRouteErrorResult | null {
  const meta = errorMeta(err);

  if (
    meta.code === STAFF_CREDENTIAL_ERROR_CODE.MANAGER_PROMOTION_PASSWORD_REQUIRED ||
    meta.code === STAFF_CREDENTIAL_ERROR_CODE.MANAGER_PASSWORD_WEAK
  ) {
    return {
      status: 400,
      body: { error: meta.message, code: meta.code },
    };
  }

  if (
    meta.name === "StaffCredentialValidationError" ||
    (meta.status === 400 && staffCredentialCodeFromMessage(meta.message))
  ) {
    const code =
      meta.code ?? staffCredentialCodeFromMessage(meta.message) ?? STAFF_CREDENTIAL_ERROR_CODE.MANAGER_PASSWORD_WEAK;
    return { status: 400, body: { error: meta.message, code } };
  }

  if (err instanceof StaffCredentialSyncError) {
    const fromUpstream = parseOrchestratorValidationFromSyncMessage(meta.message);
    if (fromUpstream) return fromUpstream;
  }

  return null;
}

export function withStaffCredentialRouteError(
  err: unknown,
  fallback: (error: unknown) => SatelliteRouteErrorResult,
): SatelliteRouteErrorResult {
  return describeStaffCredentialRouteError(err) ?? fallback(err);
}