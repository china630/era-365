import type { KitHeaderSource } from "@era/satellite-kit";
import { resolveClinicPoolOrganizationId } from "@/lib/resolve-clinic-pool-org";

/** Public booking: single pool org or host-bound orgNo; reject foreign explicit ids. */
export async function resolvePublicBookingOrganizationId(
  explicit: string | null | undefined,
  headers?: KitHeaderSource,
): Promise<string> {
  return resolveClinicPoolOrganizationId({ organizationId: explicit, headers });
}