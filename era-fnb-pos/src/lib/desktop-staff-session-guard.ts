import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { pinStaffRosterIdFromSession } from "@/lib/outlet-session-scope";
import { hasStaffOutletAccess } from "@/lib/staff-outlet-access.service";
import { prisma } from "@/lib/prisma";

export type DesktopStaffGuardDenied = {
  error: string;
  status: number;
  code: string;
};

/** Validates a desktop PIN staff session against the bound device org and outlet. */
export async function assertDesktopPinStaffSession(
  device: { organizationId: string; outletId: string | null },
  session: SatelliteStaffSessionPayload | null,
): Promise<DesktopStaffGuardDenied | null> {
  if (!session) {
    return { error: "Staff session required", status: 401, code: "STAFF_REQUIRED" };
  }
  const org = device.organizationId.trim();
  const sessionOrg = session.organizationId?.trim() ?? "";
  if (!sessionOrg || sessionOrg !== org) {
    return { error: "Forbidden", status: 403, code: "FORBIDDEN" };
  }
  if (session.pin !== true) {
    return { error: "Forbidden", status: 403, code: "FORBIDDEN" };
  }
  const deviceOutlet = device.outletId?.trim() ?? "";
  if (!deviceOutlet) {
    return { error: "Outlet is required", status: 400, code: "TERMINAL_NO_OUTLET" };
  }
  const sessionOutlet = session.outletId?.trim() ?? "";
  if (!sessionOutlet || sessionOutlet !== deviceOutlet) {
    return { error: "Forbidden", status: 403, code: "FORBIDDEN" };
  }
  const staffId = await pinStaffRosterIdFromSession(session);
  if (!staffId) {
    return { error: "Forbidden", status: 403, code: "FORBIDDEN" };
  }
  const staff = await prisma.staffRoster.findFirst({
    where: { id: staffId, organizationId: org },
    select: { id: true, active: true },
  });
  if (!staff?.active) {
    return { error: "Forbidden", status: 403, code: "FORBIDDEN" };
  }
  const allowed = await hasStaffOutletAccess(org, staffId, deviceOutlet);
  if (!allowed) {
    return { error: "Forbidden", status: 403, code: "FORBIDDEN" };
  }
  return null;
}