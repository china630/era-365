import { UnauthorizedException } from "@nestjs/common";
import { UserRole } from "@era365/database";
import {
  isStaffPinLikePassword,
  CP_COMPLEX_PASSWORD_MEMBERSHIP_ROLES,
} from "./staff-password-policy";
import { resolveStaffIdentifierKind } from "./staff-identifier.util";

/** Roles allowed to use orchestrator web `POST /auth/login` (email + complex password). */
export const ORCHESTRATOR_PORTAL_LOGIN_ROLES: ReadonlySet<UserRole> = new Set([
  UserRole.OWNER,
  UserRole.ADMIN,
  UserRole.ACCOUNTANT,
  UserRole.HR_OFFICER,
  UserRole.HR_MANAGER,
  UserRole.DIRECTOR,
  UserRole.AUDITOR,
  UserRole.PARTNER,
]);

export function assertOrchestratorPortalLoginAttempt(input: {
  identifier: string;
  password: string;
  isSuperAdmin?: boolean;
  membershipRole?: UserRole | null;
}): void {
  if (input.isSuperAdmin) return;

  const kind = resolveStaffIdentifierKind(input.identifier);
  if (kind !== "EMAIL") {
    throw new UnauthorizedException("Invalid credentials");
  }
  if (isStaffPinLikePassword(input.password)) {
    throw new UnauthorizedException("Invalid credentials");
  }

  const role = input.membershipRole;
  if (!role || !ORCHESTRATOR_PORTAL_LOGIN_ROLES.has(role)) {
    throw new UnauthorizedException("Invalid credentials");
  }
}