import { listCronOrganizationIds, runWithSatelliteTenant } from "@era/satellite-kit";
import { fetchClinicPoolOrganizationIds } from "@/lib/cron-organization-ids";

export async function listClinicPoolOrganizationIds(): Promise<string[]> {
  return listCronOrganizationIds(fetchClinicPoolOrganizationIds);
}

/** First org in the pool where `probe` returns a truthy value. */
export async function findInClinicPool<T>(
  probe: (organizationId: string) => Promise<T | null | undefined>,
): Promise<{ organizationId: string; value: T } | null> {
  const organizationIds = await listClinicPoolOrganizationIds();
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
  const organizationIds = await listClinicPoolOrganizationIds();
  const out: T[] = [];
  for (const organizationId of organizationIds) {
    const chunk = await runWithSatelliteTenant({ organizationId }, async () => await collect(organizationId));
    out.push(...chunk);
  }
  return out;
}