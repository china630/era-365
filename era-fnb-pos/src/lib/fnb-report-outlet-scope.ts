import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import {
  sessionHasFnbPermission,
  toFnbPermissionSession,
} from "@/lib/auth/permission-check";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/auth/permissions";
import {
  listOutletsVisibleToSession,
  sessionResolvedOutletId,
} from "@/lib/outlet-session-scope";

export type ResolveReportOutletResult =
  | { ok: true; outletId: string; canPickOutlet: boolean }
  | { ok: false; error: string; status: number };

/** Resolve outlet for sales reports; PIN is pinned to session outlet. */
export async function resolveReportOutletForSession(input: {
  session: SatelliteStaffSessionPayload;
  cookieOutletId?: string;
  requestedOutletId?: string;
}): Promise<ResolveReportOutletResult> {
  const canPickOutlet =
    input.session.pin !== true &&
    sessionHasFnbPermission(
      toFnbPermissionSession(input.session),
      PERMISSIONS.OUTLET_BIND,
    );

  if (input.session.pin === true) {
    const outletId = sessionResolvedOutletId(input.session, input.cookieOutletId);
    if (!outletId) return { ok: false, error: "OUTLET_REQUIRED", status: 400 };
    if (input.requestedOutletId && input.requestedOutletId !== outletId) {
      return { ok: false, error: "Forbidden", status: 403 };
    }
    return { ok: true, outletId, canPickOutlet: false };
  }

  const active = await prisma.outlet.findMany({
    where: { active: true },
    select: { id: true },
  });
  const allIds = active.map((row) => row.id);
  const visible = await listOutletsVisibleToSession(input.session, allIds);

  const requested = input.requestedOutletId?.trim();
  if (requested) {
    if (!visible.includes(requested)) {
      return { ok: false, error: "Forbidden", status: 403 };
    }
    return { ok: true, outletId: requested, canPickOutlet };
  }

  const fallback = sessionResolvedOutletId(input.session, input.cookieOutletId);
  if (fallback && visible.includes(fallback)) {
    return { ok: true, outletId: fallback, canPickOutlet };
  }
  if (visible.length >= 1) {
    return { ok: true, outletId: visible[0]!, canPickOutlet };
  }
  return { ok: false, error: "No outlet available", status: 400 };
}