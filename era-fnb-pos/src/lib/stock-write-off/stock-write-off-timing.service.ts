import {
  fetchStockWriteOffPolicy,
  resolveActivePolicyTimingMode,
  resolveEffectiveStockWriteOffTiming,
  SATELLITE_STOCK_WRITE_OFF_KEYS,
} from "@era/satellite-kit";
import { bakuDateKey } from "@era/satellite-kit/time";
import type { StockWriteOffTimingMode } from "@era/contracts";
import { getFnbSetting } from "@/lib/fnb-settings";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";

export type ResolvedFnbStockTiming = Exclude<StockWriteOffTimingMode, "DEFAULT">;

/**
 * Spec §28.3.5 (F&B): no orchestrator row yet = tenant existed before policy SSOT — keep pay-time
 * path (`LEGACY_PAY`) or disabled stock until an admin creates/changes policy. Explicit `DEFAULT`
 * in orchestrator = new connection / admin-chosen default → §28.3.1 resolution (NA vs immediate).
 */
async function legacyModeWithoutOrchPolicy(organizationId: string): Promise<ResolvedFnbStockTiming> {
  const enabled = await getFnbSetting("stock.consumptionEnabled", { org: organizationId });
  return enabled ? "LEGACY_PAY" : "DISABLED";
}

export async function resolveFnbStockWriteOffTiming(
  organizationId: string,
): Promise<ResolvedFnbStockTiming> {
  let mode: StockWriteOffTimingMode | null = null;
  try {
    const policy = await fetchStockWriteOffPolicy(
      organizationId,
      SATELLITE_STOCK_WRITE_OFF_KEYS.FNB,
    );
    if (!policy) {
      return legacyModeWithoutOrchPolicy(organizationId);
    }
    mode = resolveActivePolicyTimingMode(policy, bakuDateKey(new Date()));
  } catch {
    return legacyModeWithoutOrchPolicy(organizationId);
  }
  if (mode === "DEFAULT") {
    const enabled = await getFnbSetting("stock.consumptionEnabled", { org: organizationId });
    if (!enabled) return "DISABLED";
  }
  const profile = await getFnbOrgProfile(organizationId);
  const nightAuditAvailable = profile.hotelMode === true;
  return resolveEffectiveStockWriteOffTiming({ timingMode: mode, nightAuditAvailable });
}