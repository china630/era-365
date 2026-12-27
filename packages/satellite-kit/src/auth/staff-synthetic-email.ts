/** Must stay aligned with orchestrator `staff-identifier.util` synthetic mailboxes. */
export const STAFF_SYNTHETIC_EMAIL_DOMAIN = "@staff.era365.internal";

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