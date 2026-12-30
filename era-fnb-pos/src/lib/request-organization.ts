import {
  enterSatelliteTenant,
  resolveSatelliteTenantOrgId,
  runWithSatelliteTenant,
} from "@era/satellite-kit";

/**
 * Org for this Node request: ALS (session enterWith) first, then process bind.
 * Prefer this over satelliteOrganizationId() for ops stamps on SHARED.
 */
export function requestOrganizationId(): string {
  const id = resolveSatelliteTenantOrgId();
  if (!id) {
    throw new Error("Tenant organizationId unavailable (filter skipped or unbound)");
  }
  return id;
}

/** Bind ALS for the rest of this S2S / request call chain. */
export function enterRequestTenant(organizationId: string): void {
  const trimmed = organizationId.trim();
  if (!trimmed) throw new Error("organizationId required");
  enterSatelliteTenant({ organizationId: trimmed });
}

/** S2S / internal routes: bind ALS for full async handler (SHARED). ADR §1.1 */
export async function runInS2SRequestTenant<T>(
  organizationId: string,
  fn: () => Promise<T>,
): Promise<T> {
  const trimmed = organizationId.trim();
  if (!trimmed) throw new Error("organizationId required");
  return runWithSatelliteTenant({ organizationId: trimmed }, async () => {
    enterRequestTenant(trimmed);
    return await fn();
  });
}

export function assertS2SOrganizationIdHeader(
  organizationId: string,
  headerOrganizationId: string | null | undefined,
): void {
  const header = headerOrganizationId?.trim();
  const body = organizationId.trim();
  if (header && header !== body) {
    throw new Error("organizationId does not match x-era-organization-id");
  }
}
