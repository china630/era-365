import { satelliteRuntimeConfig } from "./runtime-config-core";
import {
  resolveSatelliteOrganizationId,
  SatelliteOrganizationUnboundError,
} from "./organization-bind-runtime";
import {
  enterSatelliteTenant,
  peekSatelliteRequestOrganizationId,
  runWithSatelliteTenant,
} from "./satellite-tenant-context";

/** Runtime / Sync topology is a multi-tenant SHARED pool. */
export function isSharedDeploymentTopology(): boolean {
  return satelliteRuntimeConfig().deploymentTopology === "SHARED";
}

/** DEDICATED, ONPREM, or topology not yet Synced (appliance / lab default). */
export function isSingleOrganizationDeployment(): boolean {
  return !isSharedDeploymentTopology();
}

/** Process bind UUID for single-org installs; throws when unbound. */
export function resolveSingleOrganizationIdOrThrow(): string {
  return resolveSatelliteOrganizationId().organizationId;
}

/**
 * DEDICATED / ONPREM (and unconfigured): open ALS from the one process-bound org when
 * the request has not already entered a tenant (staff JWT, S2S body, etc.).
 * SHARED: no-op — org must come from the request only.
 */
export function enterSingleOrganizationTenantIfNeeded(): string | undefined {
  if (isSharedDeploymentTopology()) {
    return peekSatelliteRequestOrganizationId();
  }
  const existing = peekSatelliteRequestOrganizationId();
  if (existing) return existing;
  const { organizationId } = resolveSatelliteOrganizationId();
  enterSatelliteTenant({ organizationId });
  return organizationId;
}

/**
 * Background timers / boot hooks on a single-org machine: run work inside explicit ALS.
 * SHARED callers must use `runCronForEachTenant` / pool iteration instead.
 */
export async function runInSingleOrganizationTenant<T>(
  fn: () => Promise<T>,
): Promise<T> {
  const organizationId = resolveSingleOrganizationIdOrThrow();
  return runWithSatelliteTenant({ organizationId }, async () => await fn());
}

export function assertSingleOrganizationTenantAvailable(): void {
  if (isSharedDeploymentTopology()) {
    throw new SatelliteOrganizationUnboundError(
      "SHARED pool forbids implicit process organization context",
    );
  }
  resolveSingleOrganizationIdOrThrow();
}