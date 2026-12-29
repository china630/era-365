import { runInSatelliteTenant, type UnifiedIndustryStaffLoginResult } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { ensureSystemFnbRoles, resolveFnbEdition } from "@/lib/auth/ensure-system-fnb-roles";
import { ROLE_CODES } from "@/lib/auth/permissions";
import { hasFnbPermissionBypass } from "@/lib/auth/permission-check";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";
import { listTerminalStaffRoster } from "@/lib/labor-pin";

export type FnbTerminalBindAuth = Extract<UnifiedIndustryStaffLoginResult, { ok: true }>;

export type FnbTerminalBindFlowResult =
  | {
      kind: "needOutlet";
      outlets: Array<{ id: string; code: string; name: string; shapeHint: string | null }>;
    }
  | {
      kind: "bound";
      outlet: { id: string; code: string; name: string };
      staff: Awaited<ReturnType<typeof listTerminalStaffRoster>>;
    }
  | { kind: "error"; status: number; error: string };

/** Post-unified-auth terminal bind (manager). Requires explicit tenant — SHARED clears process bind. */
export async function runFnbTerminalBindAfterAuth(input: {
  auth: FnbTerminalBindAuth;
  outletId: string;
}): Promise<FnbTerminalBindFlowResult> {
  const organizationId = input.auth.organizationId;
  const outletId = input.outletId.trim();
  return runInSatelliteTenant(organizationId, async () => {
    const profile = await getFnbOrgProfile(organizationId);
    const edition = resolveFnbEdition(profile.edition);
    await ensureSystemFnbRoles(prisma, organizationId, edition);
    const refreshed = await prisma.user.findFirst({
      where: { id: input.auth.user.id, organizationId },
      include: { role: true },
    });
    if (!refreshed || refreshed.status !== "ACTIVE") {
      return { kind: "error", status: 401, error: "Invalid credentials" };
    }
    const bypass = hasFnbPermissionBypass({
      login: refreshed.login,
      email: refreshed.email ?? undefined,
      role: refreshed.role.code,
      isOwner: false,
    });
    const manager = refreshed.role.code === ROLE_CODES.MANAGER;
    if (!bypass && !manager) {
      return { kind: "error", status: 403, error: "TERMINAL_BIND_DENIED" };
    }
    if (!outletId) {
      const outlets = await prisma.outlet.findMany({
        where: { organizationId, active: true, capTill: true },
        orderBy: { code: "asc" },
        select: { id: true, code: true, name: true, shapeHint: true },
      });
      return { kind: "needOutlet", outlets };
    }
    const outlet = await prisma.outlet.findFirst({
      where: { id: outletId, organizationId, active: true },
    });
    if (!outlet) return { kind: "error", status: 404, error: "Outlet not found" };
    if (outlet.capTill === false) {
      return {
        kind: "error",
        status: 400,
        error: "Outlet has no till — pick a floor/café point",
      };
    }
    const staff = await listTerminalStaffRoster(organizationId, outlet.id);
    return {
      kind: "bound",
      outlet: { id: outlet.id, code: outlet.code, name: outlet.name },
      staff,
    };
  });
}