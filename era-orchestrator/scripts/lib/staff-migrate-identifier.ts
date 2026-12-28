/** Script-local staff alias helpers (keep migration bundle free of apps/api imports). */

export const STAFF_SYNTHETIC_EMAIL_DOMAIN = "@staff.era365.internal";

export type StaffAliasKindLiteral = "LOGIN" | "PHONE";

export function normalizeStaffLoginAliasValue(
  kind: StaffAliasKindLiteral,
  raw: string,
): string {
  const trimmed = raw.trim();
  if (kind === "PHONE") {
    return trimmed.replace(/\s+/g, "");
  }
  return trimmed.toLowerCase();
}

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

export function listStaffAliasClaimsForRow(row: {
  organizationId: string;
  login: string;
  phone: string | null;
}): Array<{ kind: StaffAliasKindLiteral; normalizedValue: string }> {
  const out: Array<{ kind: StaffAliasKindLiteral; normalizedValue: string }> = [];
  if (row.login?.trim()) {
    out.push({
      kind: "LOGIN",
      normalizedValue: normalizeStaffLoginAliasValue("LOGIN", row.login),
    });
  }
  if (row.phone?.trim()) {
    out.push({
      kind: "PHONE",
      normalizedValue: normalizeStaffLoginAliasValue("PHONE", row.phone),
    });
  }
  return out;
}