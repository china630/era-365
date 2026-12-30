import {
  fetchPoolOrganizationIdsFromOrch,
  listCronOrganizationIds,
  runWithSatelliteTenant,
  satelliteRuntimeConfig,
} from "@era/satellite-kit";
import { resolveSatelliteOrganizationId } from "@era/satellite-kit/tenancy/boot";
import { discoverIntegrationWorkerOrganizationIds } from "@/lib/integrations/integration-connection-routing";

export async function listCrmIntegrationWorkerOrganizationIds(): Promise<string[]> {
  const topo = satelliteRuntimeConfig().deploymentTopology;
  if (topo !== "SHARED") {
    const { organizationId } = resolveSatelliteOrganizationId();
    const id = organizationId?.trim();
    return id ? [id] : [];
  }
  const fromEnv = (process.env.ERA_CRON_ORGANIZATION_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (fromEnv.length) return [...new Set(fromEnv)];
  try {
    return await listCronOrganizationIds(() =>
      fetchPoolOrganizationIdsFromOrch({ satelliteKey: "industry_crm" }),
    );
  } catch {
    return discoverIntegrationWorkerOrganizationIds();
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