import { StaffLoginAliasKind } from "@era365/database";

export const STAFF_SYNTHETIC_EMAIL_DOMAIN = "@staff.era365.internal";

export function isStaffSyntheticEmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith(STAFF_SYNTHETIC_EMAIL_DOMAIN);
}

/** Normalize login or phone for alias lookup; emails lowercased in resolveStaffIdentifierKind. */
export function normalizeStaffLoginAliasValue(
  kind: StaffLoginAliasKind,
  raw: string,
): string {
  const trimmed = raw.trim();
  if (kind === StaffLoginAliasKind.PHONE) {
    return trimmed.replace(/\s+/g, "");
  }
  return trimmed.toLowerCase();
}

export function resolveStaffIdentifierKind(raw: string): "EMAIL" | StaffLoginAliasKind {
  const id = raw.trim();
  if (id.includes("@")) return "EMAIL";
  if (/^\+?\d{6,}$/.test(id.replace(/\s+/g, ""))) {
    return StaffLoginAliasKind.PHONE;
  }
  return StaffLoginAliasKind.LOGIN;
}

/** Deterministic synthetic mailbox when satellite staff has no email. */
export function buildStaffSyntheticEmail(input: {
  login: string;
  organizationId: string;
}): string {
  const loginPart = input.login
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "staff";
  const orgSlice = input.organizationId.replace(/-/g, "").slice(0, 12);
  return `${loginPart}.${orgSlice}${STAFF_SYNTHETIC_EMAIL_DOMAIN}`;
}