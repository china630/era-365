import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { assertPinSessionOutletAccess } from "@/lib/outlet-session-scope";

export type CatalogSnapshotScopeResult =
  | { ok: true; outletId: string }
  | { ok: false; status: number; error: string };

export async function resolveCatalogSnapshotOutletScope(
  session: SatelliteStaffSessionPayload | null | undefined,
  requestedOutletId: string,
): Promise<CatalogSnapshotScopeResult> {
  const outletId = requestedOutletId.trim();
  if (!outletId) {
    return { ok: false, status: 400, error: "outletId required for catalog snapshot" };
  }
  if (session?.pin === true) {
    const denied = await assertPinSessionOutletAccess(session, outletId);
    if (denied) {
      return { ok: false, status: denied.status, error: denied.error };
    }
  }
  return { ok: true, outletId };
}