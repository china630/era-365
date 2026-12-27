import { BadRequestException } from "@nestjs/common";
import { StaffCredentialClass, UserRole } from "@era365/database";

const PIN_LIKE = /^\d{4,8}$/;

/** Frontline staff may use a short numeric PIN at satellites; CP portal and managers use complex passwords. */
export const CP_COMPLEX_PASSWORD_MEMBERSHIP_ROLES: ReadonlySet<UserRole> =
  new Set([
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.ACCOUNTANT,
    UserRole.HR_OFFICER,
    UserRole.HR_MANAGER,
    UserRole.DIRECTOR,
    UserRole.PARTNER,
    UserRole.AUDITOR,
    UserRole.DEPARTMENT_HEAD,
    UserRole.PROCUREMENT,
    UserRole.WAREHOUSE_KEEPER,
  ]);

export function isStaffPinLikePassword(plain: string): boolean {
  return PIN_LIKE.test(plain.trim());
}

export function isComplexStaffPassword(plain: string): boolean {
  const p = plain.trim();
  if (p.length < 8) return false;
  if (PIN_LIKE.test(p)) return false;
  return true;
}

export function assertPlainPasswordForMembershipRole(
  plain: string,
  membershipRole: UserRole,
): void {
  if (!CP_COMPLEX_PASSWORD_MEMBERSHIP_ROLES.has(membershipRole)) {
    return;
  }
  if (!isComplexStaffPassword(plain)) {
    throw new BadRequestException(
      "Complex password required for this role (minimum 8 characters, not a 4–8 digit PIN)",
    );
  }
}

export function assertPlainPasswordForAnyMembershipRoles(
  plain: string,
  roles: UserRole[],
): void {
  const needsComplex = roles.some((r) =>
    CP_COMPLEX_PASSWORD_MEMBERSHIP_ROLES.has(r),
  );
  if (!needsComplex) return;
  assertPlainPasswordForMembershipRole(plain, UserRole.ADMIN);
}

export function assertPlainPasswordForStaffCredentialClass(
  plain: string,
  staffCredentialClass: StaffCredentialClass | null | undefined,
): void {
  if (staffCredentialClass !== StaffCredentialClass.MANAGER) return;
  assertPlainPasswordForMembershipRole(plain, UserRole.ADMIN);
}

export const MANAGER_PROMOTION_PASSWORD_MESSAGE =
  "Manager promotion requires a new complex password in the same request (minimum 8 characters, not a 4–8 digit PIN)";

/** STAFF → MANAGER tier change must include a new complex password in the same S2S call. */
export function assertManagerPromotionIncludesPassword(input: {
  previousStaffCredentialClass: StaffCredentialClass;
  nextStaffCredentialClass: StaffCredentialClass;
  plainPassword?: string | null;
}): void {
  const promoted =
    input.nextStaffCredentialClass === StaffCredentialClass.MANAGER &&
    input.previousStaffCredentialClass !== StaffCredentialClass.MANAGER;
  if (promoted && !(input.plainPassword?.trim())) {
    throw new BadRequestException({
      code: "MANAGER_PROMOTION_PASSWORD_REQUIRED",
      message: MANAGER_PROMOTION_PASSWORD_MESSAGE,
    });
  }
}

/** Unified S2S policy: CP membership roles + satellite manager/admin tier. */
export function assertPlainPasswordForStaffAccount(input: {
  plain: string;
  membershipRoles: UserRole[];
  staffCredentialClass?: StaffCredentialClass | null;
}): void {
  assertPlainPasswordForAnyMembershipRoles(input.plain, input.membershipRoles);
  assertPlainPasswordForStaffCredentialClass(
    input.plain,
    input.staffCredentialClass,
  );
}