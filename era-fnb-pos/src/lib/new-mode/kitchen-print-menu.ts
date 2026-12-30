import { fnbCan } from "@/lib/auth/permission-check";
import { PERMISSIONS } from "@/lib/auth/permissions";
import type { OpsNavProfile } from "@era/satellite-kit/ui";

export type MeNav = { role?: string; permissions?: string[]; pin?: boolean } | null;

export function outletTillCapFromProfile(profile: OpsNavProfile | null): boolean {
  const raw = profile?.raw?.selectedOutlet;
  const c =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as { till?: boolean; tables?: boolean; buffetPlanner?: boolean })
      : null;
  if (!c) return true;
  if (typeof c.till === "boolean") return c.till !== false;
  return true;
}

export function kitchenKdsModuleEnabled(profile: OpsNavProfile | null): boolean {
  if (!profile) return false;
  return profile.modules.includes("fnb_kitchen_kds");
}

/** Spec §11.2.13 — `/garson`, sales group, waiter kitchen screen. */
export function canShowNewModeGarson(me: MeNav, profile: OpsNavProfile | null): boolean {
  if (!outletTillCapFromProfile(profile)) return false;
  if (!kitchenKdsModuleEnabled(profile)) return false;
  return fnbCan(me, PERMISSIONS.SCREEN_WAITER_KITCHEN);
}

/** Spec §11.2.21 — `/kds`, sales group. */
export function canShowNewModeKds(me: MeNav, profile: OpsNavProfile | null): boolean {
  if (!outletTillCapFromProfile(profile)) return false;
  if (!kitchenKdsModuleEnabled(profile)) return false;
  return fnbCan(me, PERMISSIONS.SCREEN_KDS);
}

/** Spec §11.2.28 — `/print-queue`, system group (any of lines / sales / kds). */
export function canShowNewModePrintQueue(me: MeNav, profile: OpsNavProfile | null): boolean {
  if (!outletTillCapFromProfile(profile)) return false;
  return (
    fnbCan(me, PERMISSIONS.TICKETS_LINES) ||
    fnbCan(me, PERMISSIONS.SCREEN_SALES) ||
    fnbCan(me, PERMISSIONS.SCREEN_KDS)
  );
}