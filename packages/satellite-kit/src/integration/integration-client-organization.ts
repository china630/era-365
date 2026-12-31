import { SatelliteOrganizationUnboundError } from "../tenancy/organization-bind-runtime";
import { peekSatelliteRequestOrganizationId } from "../tenancy/satellite-tenant-context";

export type IntegrationClientOrganizationOptions = {
  /** Per-call org (S2S body field, queue row, script flag). */
  organizationId?: string;
  /**
   * @deprecated Process bind is not a client fallback (PR15). Only explicit + ALS apply.
   */
  allowProcessBindFallback?: boolean;
};

/**
 * Org for kit HTTP clients (workforce policy, MDM, platform catalog, fiscal).
 * Resolution order: explicit per-call id → request ALS. No process bind.
 */
export function resolveIntegrationClientOrganizationId(
  opts?: IntegrationClientOrganizationOptions,
): string | undefined {
  const explicit = opts?.organizationId?.trim();
  if (explicit) return explicit;
  const fromRequest = peekSatelliteRequestOrganizationId();
  if (fromRequest) return fromRequest;
  return undefined;
}

/** Same resolution order; throws when no org is available (fiscal and other required paths). */
export function requireIntegrationClientOrganizationId(
  explicit?: string,
): string {
  const trimmed = explicit?.trim();
  if (trimmed) return trimmed;
  const fromRequest = peekSatelliteRequestOrganizationId();
  if (fromRequest) return fromRequest;
  throw new SatelliteOrganizationUnboundError(
    "Integration client requires organizationId from explicit argument or request ALS",
  );
}