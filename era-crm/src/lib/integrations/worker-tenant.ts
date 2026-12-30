import { runWithSatelliteTenant } from "@era/satellite-kit";
import { resolveSatelliteOrganizationId } from "@era/satellite-kit/tenancy/boot";

/**
 * DEDICATED / bound SHARED: run integration worker Prisma under the process org.
 * SHARED without bind: callers must idle before reaching here (`integrationWorkerBlocker`).
 */
export async function runWithCrmWorkerTenant<T>(fn: () => Promise<T>): Promise<T> {
  const { organizationId } = resolveSatelliteOrganizationId();
  return runWithSatelliteTenant({ organizationId }, async () => await fn());
}