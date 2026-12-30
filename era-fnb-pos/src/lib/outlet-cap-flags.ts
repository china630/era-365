import type { OpsNavProfile } from "@era/satellite-kit/ui";

export type OutletCapFlags = { till: boolean; tables: boolean; buffetPlanner: boolean };

/** Selected-outlet capabilities — shared by FnbOpsShell and new-mode overflow menu. */
export function capsFromProfile(profile: OpsNavProfile | null): OutletCapFlags {
  const raw = profile?.raw?.selectedOutlet;
  const c =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as { capabilities?: OutletCapFlags }).capabilities
      : null;
  if (c && typeof c === "object") {
    return {
      till: c.till !== false,
      tables: c.tables !== false,
      buffetPlanner: c.buffetPlanner === true,
    };
  }
  return { till: true, tables: true, buffetPlanner: true };
}