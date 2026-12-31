import type { UserRole } from "@era365/database";

export type EraJwtPayload = {
  sub: string;
  email: string;
  organizationId: string | null;
  /** Primary membership role (backward compatible). */
  role: UserRole | null;
  /** All active roles for the org context (v1: single role). */
  roles: UserRole[];
  isOwner: boolean;
  permissions?: string[];
  isSuperAdmin?: boolean;
  /** Mirrors `users.session_version`; bumped on password reset / force change. */
  sessionVersion?: number;
  /** Per-login session id — revoked on logout without bumping global sessionVersion. */
  sid?: string;
};
