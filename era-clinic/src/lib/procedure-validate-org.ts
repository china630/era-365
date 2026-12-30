import type { KitHeaderSource } from "@era/satellite-kit";
import { resolveClinicPoolOrganizationId } from "@/lib/resolve-clinic-pool-org";

/**
 * Hotel S2S and other internal callers: body/header org preferred; when omitted and
 * exactly one org is enabled in the pool, use it (Nafta SHARED compat — temporary).
 */
export async function resolveProcedureValidateOrganizationId(
  bodyOrg: string | undefined,
  headerOrg: string | null,
  headers?: KitHeaderSource,
): Promise<string> {
  return resolveClinicPoolOrganizationId({
    organizationId: bodyOrg?.trim() || headerOrg?.trim() || undefined,
    headers,
  });
}