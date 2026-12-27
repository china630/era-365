import type { StaffLoginAliasKind } from "@era365/database";

export const STAFF_SYNTHETIC_EMAIL_DOMAIN = "@staff.era365.internal";

export type StaffAliasKindLiteral = "LOGIN" | "PHONE";

export function isStaffSyntheticEmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith(STAFF_SYNTHETIC_EMAIL_DOMAIN);
}

/** Normalize login or phone for alias lookup; emails lowercased in resolveStaffIdentifierKind. */
export function normalizeStaffLoginAliasValue(
  kind: StaffLoginAliasKind | StaffAliasKindLiteral,
  raw: string,
): string {
  const trimmed = raw.trim();
  if (kind === "PHONE") {
    return trimmed.replace(/\s+/g, "");
  }
  return trimmed.toLowerCase();
}

export function resolveStaffIdentifierKind(
  raw: string,
): "EMAIL" | StaffAliasKindLiteral {
  const id = raw.trim();
  if (id.includes("@")) return "EMAIL";
  const compact = id.replace(/\s+/g, "");
  if (id.startsWith("+")) return "PHONE";
  if (/^\d{10,}$/.test(compact)) return "PHONE";
  return "LOGIN";
}

/** Alias kinds to attempt for org-scoped lookup (LOGIN before PHONE for digit logins). */
export function staffAliasKindsToTry(raw: string): StaffAliasKindLiteral[] {
  const id = raw.trim();
  if (!id || id.includes("@")) return [];
  const kinds: StaffAliasKindLiteral[] = ["LOGIN"];
  const compact = id.replace(/\s+/g, "");
  if (id.startsWith("+") || /^\d+$/.test(compact)) {
    kinds.push("PHONE");
  }
  return kinds;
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