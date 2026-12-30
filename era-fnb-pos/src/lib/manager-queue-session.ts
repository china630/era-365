import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { sessionHasFnbPermission } from "@/lib/auth/permission-check";
import {
  permissionForManagerOperation,
  type ManagerOperationType,
} from "@/lib/manager-operation-types";
import type { OutletScopeDenied } from "@/lib/outlet-session-scope";
import { sessionResolvedOutletId } from "@/lib/outlet-session-scope";

/** Staff who may see/decide outlet queue (excludes discount-only cashiers). */
export function staffHasManagerQueueDeciderRole(
  session: SatelliteStaffSessionPayload | null | undefined,
): boolean {
  if (!session) return false;
  return (
    sessionHasFnbPermission(session, PERMISSIONS.TICKETS_VOID) ||
    sessionHasFnbPermission(session, PERMISSIONS.TICKETS_MOVE) ||
    sessionHasFnbPermission(session, PERMISSIONS.TICKETS_IKRAM)
  );
}

export function staffCanDecideManagerOperation(
  session: SatelliteStaffSessionPayload | null | undefined,
  operationType: ManagerOperationType,
): boolean {
  if (!session) return false;
  const required = permissionForManagerOperation(operationType);
  return sessionHasFnbPermission(session, required);
}

/** PIN session may only touch data for its current outlet (not merely assigned). */
export function assertPinSessionCurrentOutlet(
  session: SatelliteStaffSessionPayload | null | undefined,
  resourceOutletId: string,
): OutletScopeDenied | null {
  if (session?.pin !== true) return null;
  const current = sessionResolvedOutletId(session);
  const resource = resourceOutletId.trim();
  if (!current || !resource || current !== resource) {
    return { error: "Forbidden", status: 403 };
  }
  return null;
}