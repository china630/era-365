import { listCronOrganizationIds, runWithSatelliteTenant } from "@era/satellite-kit";
import { fetchClinicPoolOrganizationIds } from "@/lib/cron-organization-ids";

const POOL_STALE_MS = 15 * 60_000;
let poolCache: { at: number; ids: string[] } | null = null;

/** Orch-enabled org ids for this clinic process; stale cache used when orch is briefly unavailable. */
export async function getClinicPoolOrganizationIds(): Promise<string[]> {
  try {
    const ids = await listClinicPoolOrganizationIds();
    poolCache = { at: Date.now(), ids };
    return ids;
  } catch (err) {
    if (poolCache && Date.now() - poolCache.at <= POOL_STALE_MS) {
      return poolCache.ids;
    }
    throw err;
  }
}

export async function listClinicPoolOrganizationIds(): Promise<string[]> {
  return listCronOrganizationIds(fetchClinicPoolOrganizationIds);
}

export function seedClinicPoolCacheForTests(organizationIds: string[]): void {
  poolCache = { at: Date.now(), ids: [...organizationIds] };
}

export function clearClinicPoolCacheForTests(): void {
  poolCache = null;
}

/** First org in the pool where `probe` returns a truthy value. */
export async function findInClinicPool<T>(
  probe: (organizationId: string) => Promise<T | null | undefined>,
): Promise<{ organizationId: string; value: T } | null> {
  const organizationIds = await getClinicPoolOrganizationIds();
  for (const organizationId of organizationIds) {
    const value = await runWithSatelliteTenant({ organizationId }, async () => await probe(organizationId));
    if (value != null) return { organizationId, value };
  }
  return null;
}

/** Concatenate per-org results from every pool member (SHARED registry). */
export async function collectFromClinicPool<T>(
  collect: (organizationId: string) => Promise<T[]>,
): Promise<T[]> {
  const organizationIds = await getClinicPoolOrganizationIds();
  const out: T[] = [];
  for (const organizationId of organizationIds) {
    const chunk = await runWithSatelliteTenant({ organizationId }, async () => await collect(organizationId));
    out.push(...chunk);
  }
  return out;
}