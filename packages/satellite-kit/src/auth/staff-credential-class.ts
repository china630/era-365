export const STAFF_CREDENTIAL_CLASS = {
  STAFF: "STAFF",
  MANAGER: "MANAGER",
} as const;

export type StaffCredentialClass =
  (typeof STAFF_CREDENTIAL_CLASS)[keyof typeof STAFF_CREDENTIAL_CLASS];

/** Orchestrator S2S + satellite role-edit forms (en; API message). */
export const MANAGER_PROMOTION_PASSWORD_REQUIRED_MESSAGE =
  "Manager promotion requires a new complex password in the same request (minimum 8 characters, not a 4–8 digit PIN)";

export function isPromotionToManagerCredentialTier(
  previousRoleCode: string | null | undefined,
  nextRoleCode: string | null | undefined,
): boolean {
  const prev = staffCredentialClassForRoleCode(previousRoleCode);
  const next = staffCredentialClassForRoleCode(nextRoleCode);
  return (
    next === STAFF_CREDENTIAL_CLASS.MANAGER &&
    prev !== STAFF_CREDENTIAL_CLASS.MANAGER
  );
}

/**
 * Satellite-local role code → orchestrator password tier (not CP portal membership).
 * Managers/admins must use complex passwords at orchestrator; frontline keeps PIN.
 */
export function staffCredentialClassForRoleCode(
  roleCode: string | null | undefined,
): StaffCredentialClass {
  const code = roleCode?.trim() ?? "";
  if (!code) return STAFF_CREDENTIAL_CLASS.STAFF;
  if (
    /(?:^|[_-])(ADMIN|MANAGER|DIRECTOR|OWNER|SUPERVISOR|HEAD)(?:$|[_-])/i.test(
      code,
    ) ||
    /_ADMIN$/i.test(code) ||
    /^ADMIN_/i.test(code) ||
    code === "Hotel_Admin" ||
    code === "CLINIC_ADMIN" ||
    code === "Manager"
  ) {
    return STAFF_CREDENTIAL_CLASS.MANAGER;
  }
  return STAFF_CREDENTIAL_CLASS.STAFF;
}