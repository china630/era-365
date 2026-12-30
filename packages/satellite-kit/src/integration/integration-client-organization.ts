import { resolveSatelliteOrganizationId } from "../tenancy/organization-bind-core";
import { SatelliteOrganizationUnboundError } from "../tenancy/organization-bind-runtime";
import { peekSatelliteRequestOrganizationId } from "../tenancy/satellite-tenant-context";

export type IntegrationClientOrganizationOptions = {
  /** Per-call org (S2S body field, queue row, script flag). */
  organizationId?: string;
  /**
   * When false, only explicit `organizationId` and request ALS apply — no process bind.
   * Default true keeps DEDICATED / one-off scripts working until port PRs pass org explicitly.
   */
  allowProcessBindFallback?: boolean;
};

/**
 * Org for kit HTTP clients (workforce policy, MDM, platform catalog, fiscal).
 * Request ALS wins over the process bind (SHARED multi-tenant contract, ADR §1.1).
 */
export function resolveIntegrationClientOrganizationId(
  opts?: IntegrationClientOrganizationOptions,
): string | undefined {
  const explicit = opts?.organizationId?.trim();
  if (explicit) return explicit;
  const fromRequest = peekSatelliteRequestOrganizationId();
  if (fromRequest) return fromRequest;
  if (opts?.allowProcessBindFallback === false) return undefined;
  const { organizationId: id, source } = resolveSatelliteOrganizationId({
    allowFallback: true,
  });
  return source === "fallback" ? undefined : id;
}

/** Same resolution order; throws when no org is available (fiscal and other required paths). */
export function requireIntegrationClientOrganizationId(
  explicit?: string,
): string {
  const trimmed = explicit?.trim();
  if (trimmed) return trimmed;
  const fromRequest = peekSatelliteRequestOrganizationId();
  if (fromRequest) return fromRequest;
  try {
    return resolveSatelliteOrganizationId().organizationId;
  } catch (err) {
    if (err instanceof SatelliteOrganizationUnboundError) {
      throw new SatelliteOrganizationUnboundError(
        "Integration client requires organizationId from request context, explicit argument, or process bind",
      );
    }
    throw err;
  }
}