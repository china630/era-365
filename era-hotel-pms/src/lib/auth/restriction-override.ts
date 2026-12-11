import type { SatelliteSessionPayload } from '@era/satellite-kit';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';

/** A clerk cannot skip rate restrictions. Rates admin must ask for it explicitly. */
export function resolveRestrictionOverride(
  session: SatelliteSessionPayload | null,
  requested: boolean | undefined,
): boolean {
  if (!requested) return false;
  assertPermission(session, PERMISSIONS.RATES_ADMIN);
  return true;
}
