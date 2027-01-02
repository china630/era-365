import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import {
  sessionHasFnbPermission,
  toFnbPermissionSession,
} from "@/lib/auth/permission-check";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { hasStaffOutletAccess, listActiveStaffOutletIds } from "@/lib/staff-outlet-access.service";

export type OutletScopeDenied = { error: string; status: number };

export async function pinStaffRosterIdFromSession(
  session: SatelliteStaffSessionPayload,
): Promise<string | null> {
  if (session.pin !== true) return null;
  const sub = session.sub?.trim();
  return sub || null;
}

/** Ensures PIN staff may use this outlet; password sessions rely on outlet_bind for switching. */
export async function assertPinSessionOutletAccess(
  session: SatelliteStaffSessionPayload,
  outletId: string,
): Promise<OutletScopeDenied | null> {
  if (session.pin !== true) return null;
  const staffId = await pinStaffRosterIdFromSession(session);
  const org = session.organizationId?.trim();
  const outlet = outletId.trim();
  if (!staffId || !org || !outlet) {
    return { error: "Forbidden", status: 403 };
  }
  const ok = await hasStaffOutletAccess(org, staffId, outlet);
  if (!ok) return { error: "Forbidden", status: 403 };
  return null;
}

export function sessionResolvedOutletId(
  session: SatelliteStaffSessionPayload | null,
  cookieOutletId?: string,
): string | null {
  const fromJwt = session?.outletId?.trim();
  const fromCookie = cookieOutletId?.trim();
  return fromJwt || fromCookie || null;
}

export async function listOutletsVisibleToSession(
  session: SatelliteStaffSessionPayload,
  outletIds: string[],
): Promise<string[]> {
  if (session.pin === true) {
    const staffId = session.sub?.trim();
    const org = session.organizationId?.trim();
    if (!staffId || !org) return [];
    const allowed = new Set(await listActiveStaffOutletIds(org, staffId));
    return outletIds.filter((id) => allowed.has(id));
  }
  if (
    sessionHasFnbPermission(
      toFnbPermissionSession(session),
      PERMISSIONS.OUTLET_BIND,
    )
  ) {
    return outletIds;
  }
  const focus = sessionResolvedOutletId(session);
  return focus && outletIds.includes(focus) ? [focus] : outletIds.slice(0, 1);
}