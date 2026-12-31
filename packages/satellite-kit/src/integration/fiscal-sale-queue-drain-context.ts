import type { FiscalSaleQueueDrainContext } from "@era/fiscal";
import { runWithSatelliteTenant } from "../tenancy/satellite-tenant-context";
import { listCronOrganizationIds } from "./org-entitlement-gate";

export type CreateFiscalSaleQueueDrainContextOptions = {
  /**
   * SHARED: orch SoR pool members for this satellite process URL.
   * Ignored on DEDICATED / ONPREM (process org only).
   */
  fetchPoolOrganizationIds?: () => Promise<string[]>;
};

/**
 * Org list once per drain tick (orch registry on SHARED; bound org on DEDICATED/ONPREM)
 * and per-org ALS for backlog reads / drain.
 */
export function createFiscalSaleQueueDrainContext(
  opts: CreateFiscalSaleQueueDrainContextOptions = {},
): FiscalSaleQueueDrainContext {
  return {
    listOrganizationIds: () => listCronOrganizationIds(opts.fetchPoolOrganizationIds),
    runInOrganization: async (organizationId, fn) =>
      runWithSatelliteTenant({ organizationId }, fn),
  };
}