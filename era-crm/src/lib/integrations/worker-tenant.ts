import {
  fetchPoolOrganizationIdsFromOrch,
  listCronOrganizationIds,
  runWithSatelliteTenant,
  satelliteRuntimeConfig,
} from "@era/satellite-kit";
import { resolveSatelliteOrganizationId } from "@era/satellite-kit/tenancy/boot";

type OrgListCache = {
  ids: string[];
  poolRegistryFailed: boolean;
  at: number;
  deploymentTopology: string;
};

let orgListCache: OrgListCache | null = null;
const ORG_LIST_CACHE_MS = 60_000;

export function resetCrmWorkerOrganizationListCacheForTests(): void {
  orgListCache = null;
}

export function lastCrmWorkerPoolRegistryFailed(): boolean {
  return orgListCache?.poolRegistryFailed === true;
}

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

/** Kit SHARED cron org list (orchestrator pool only — no env override, no DB scan). */
export async function listCrmIntegrationWorkerOrganizationIds(options?: {
  bypassCache?: boolean;
}): Promise<string[]> {
  const topo = satelliteRuntimeConfig().deploymentTopology;
  if (
    !options?.bypassCache &&
    orgListCache &&
    orgListCache.deploymentTopology === topo &&
    Date.now() - orgListCache.at < ORG_LIST_CACHE_MS
  ) {
    return orgListCache.ids;
  }

  if (topo !== "SHARED") {
    const { organizationId } = resolveSatelliteOrganizationId();
    const id = organizationId?.trim();
    const ids = id ? [id] : [];
    orgListCache = { ids, poolRegistryFailed: false, at: Date.now(), deploymentTopology: topo };
    return ids;
  }
  try {
    const ids = await listCronOrganizationIds(() =>
      fetchPoolOrganizationIdsFromOrch({ satelliteKey: "industry_crm" }),
    );
    orgListCache = { ids, poolRegistryFailed: false, at: Date.now(), deploymentTopology: topo };
    return ids;
  } catch {
    orgListCache = { ids: [], poolRegistryFailed: true, at: Date.now(), deploymentTopology: topo };
    return [];
  }
}

/** Run integration worker logic for each entitled organization (SHARED-safe). */
export async function runCrmIntegrationWorkerAcrossOrganizations<T>(
  work: () => Promise<T>,
): Promise<T[]> {
  const orgIds = await listCrmIntegrationWorkerOrganizationIds();
  const results: T[] = [];
  for (const organizationId of orgIds) {
    const part = await runWithSatelliteTenant({ organizationId }, work);
    results.push(part);
  }
  return results;
}

/** @deprecated Use runCrmIntegrationWorkerAcrossOrganizations — kept for DEDICATED call sites migrating. */
export async function runWithCrmWorkerTenant<T>(fn: () => Promise<T>): Promise<T> {
  const ids = await listCrmIntegrationWorkerOrganizationIds();
  const organizationId = ids[0];
  if (!organizationId) throw new Error("Satellite organizationId is not bound");
  return runWithSatelliteTenant({ organizationId }, fn);
}