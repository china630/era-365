import { MANAGER_PROMOTION_PASSWORD_REQUIRED_MESSAGE } from "./staff-credential-class";

const PIN_LIKE = /^\d{4,8}$/;

export const STAFF_CREDENTIAL_ERROR_CODE = {
  MANAGER_PROMOTION_PASSWORD_REQUIRED: "MANAGER_PROMOTION_PASSWORD_REQUIRED",
  MANAGER_PASSWORD_WEAK: "MANAGER_PASSWORD_WEAK",
} as const;

export type StaffCredentialErrorCode =
  (typeof STAFF_CREDENTIAL_ERROR_CODE)[keyof typeof STAFF_CREDENTIAL_ERROR_CODE];

/** Matches orchestrator `isComplexStaffPassword` (manager tier / CP portal). */
export function isComplexStaffPassword(plain: string): boolean {
  const p = plain.trim();
  if (p.length < 8) return false;
  if (PIN_LIKE.test(p)) return false;
  return true;
}

export const MANAGER_PASSWORD_WEAK_MESSAGE =
  "Complex password required (minimum 8 characters, not a 4–8 digit PIN)";

export function throwStaffCredentialValidationError(
  code: StaffCredentialErrorCode,
  message?: string,
): never {
  const bodyMessage =
    message ??
    (code === STAFF_CREDENTIAL_ERROR_CODE.MANAGER_PROMOTION_PASSWORD_REQUIRED
      ? MANAGER_PROMOTION_PASSWORD_REQUIRED_MESSAGE
      : MANAGER_PASSWORD_WEAK_MESSAGE);
  throw Object.assign(new Error(bodyMessage), { status: 400, code, name: "StaffCredentialValidationError" });
}

export function assertManagerPromotionPlainPassword(plain: string | null | undefined): void {
  const trimmed = plain?.trim() ?? "";
  if (!trimmed) {
    throwStaffCredentialValidationError(
      STAFF_CREDENTIAL_ERROR_CODE.MANAGER_PROMOTION_PASSWORD_REQUIRED,
    );
  }
  if (!isComplexStaffPassword(trimmed)) {
    throwStaffCredentialValidationError(STAFF_CREDENTIAL_ERROR_CODE.MANAGER_PASSWORD_WEAK);
  }
}