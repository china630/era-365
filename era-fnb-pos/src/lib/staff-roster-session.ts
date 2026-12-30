import type { SatelliteSessionPayload } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { resolveActiveStaffByLogin } from "@/lib/staff-roster-login";

/** Stable staff roster id for waiter matching (PIN session.sub is roster id). */
export async function resolveSessionStaffRosterId(
  organizationId: string,
  session: SatelliteSessionPayload | null | undefined,
): Promise<string | null> {
  if (!session?.sub) return null;
  if (session.pin === true) {
    const row = await prisma.staffRoster.findFirst({
      where: { id: session.sub, organizationId, active: true },
      select: { id: true },
    });
    return row?.id ?? session.sub;
  }
  if (session.login?.trim()) {
    const resolved = await resolveActiveStaffByLogin(organizationId, session.login);
    if (resolved.ok) return resolved.staff.id;
  }
  return null;
}

export function ticketMatchesWaiterScope(input: {
  scope: "mine" | "all";
  waiterStaffRosterId: string | null;
  sessionStaffRosterId: string | null;
}): boolean {
  if (input.scope === "all") return true;
  if (!input.sessionStaffRosterId) return false;
  if (!input.waiterStaffRosterId) return false;
  return input.waiterStaffRosterId === input.sessionStaffRosterId;
}