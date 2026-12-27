export const STAFF_CREDENTIAL_CLASS = {
  STAFF: "STAFF",
  MANAGER: "MANAGER",
} as const;

export type StaffCredentialClass =
  (typeof STAFF_CREDENTIAL_CLASS)[keyof typeof STAFF_CREDENTIAL_CLASS];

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