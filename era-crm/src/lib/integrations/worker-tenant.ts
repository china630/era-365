import {
  fetchPoolOrganizationIdsFromOrch,
  listCronOrganizationIds,
  runWithSatelliteTenant,
  satelliteRuntimeConfig,
} from "@era/satellite-kit";
import { resolveSatelliteOrganizationId } from "@era/satellite-kit/tenancy/boot";

export type CrmIntegrationWorkerOrgSnapshot = {
  orgIds: string[];
  poolRegistryFailed: boolean;
};

/** True when SHARED workers should catch errors per org and continue. */
export function crmIntegrationWorkersUseSharedIsolation(): boolean {
  return satelliteRuntimeConfig().deploymentTopology === "SHARED";
}

export function logCrmIntegrationWorkerOrgFailure(
  workerName: string,
  organizationId: string,
  err: unknown,
): void {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`[crm-workers] ${workerName} organizationId=${organizationId} ${msg}`);
}

/**
 * Resolve entitled organizations for integration workers (no caching).
 * DEDICATED / ONPREM: current process bind on every call.
 * SHARED: orchestrator pool registry only.
 */
export async function resolveCrmIntegrationWorkerOrganizations(): Promise<CrmIntegrationWorkerOrgSnapshot> {
  const topo = satelliteRuntimeConfig().deploymentTopology;
  if (topo !== "SHARED") {
    const { organizationId } = resolveSatelliteOrganizationId();
    const id = organizationId?.trim();
    return { orgIds: id ? [id] : [], poolRegistryFailed: false };
  }
  try {
    const ids = await listCronOrganizationIds(() =>
      fetchPoolOrganizationIdsFromOrch({ satelliteKey: "industry_crm" }),
    );
    return { orgIds: ids, poolRegistryFailed: false };
  } catch {
    return { orgIds: [], poolRegistryFailed: true };
  }
}

/** @deprecated Prefer snapshot from {@link resolveCrmIntegrationWorkerOrganizations} once per tick. */
export async function listCrmIntegrationWorkerOrganizationIds(): Promise<string[]> {
  const { orgIds } = await resolveCrmIntegrationWorkerOrganizations();
  return orgIds;
}

/** Run integration worker logic for each entitled organization (SHARED-safe). */
export async function runCrmIntegrationWorkerAcrossOrganizations<T>(
  work: () => Promise<T>,
): Promise<T[]> {
  const { orgIds } = await resolveCrmIntegrationWorkerOrganizations();
  const results: T[] = [];
  for (const organizationId of orgIds) {
    const part = await runWithSatelliteTenant({ organizationId }, work);
    results.push(part);
  }
  return results;
}

/** @deprecated Use runCrmIntegrationWorkerAcrossOrganizations — kept for DEDICATED call sites migrating. */
export async function runWithCrmWorkerTenant<T>(fn: () => Promise<T>): Promise<T> {
  const { orgIds } = await resolveCrmIntegrationWorkerOrganizations();
  const organizationId = orgIds[0];
  if (!organizationId) throw new Error("Satellite organizationId is not bound");
  return runWithSatelliteTenant({ organizationId }, fn);
}