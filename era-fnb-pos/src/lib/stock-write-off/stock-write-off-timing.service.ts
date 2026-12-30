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

/** Existing tenants: consumptionEnabled true → LEGACY_PAY until admin changes orchestrator policy. */
export async function resolveFnbStockWriteOffTiming(
  organizationId: string,
): Promise<ResolvedFnbStockTiming> {
  let mode: StockWriteOffTimingMode = "DEFAULT";
  try {
    const policy = await fetchStockWriteOffPolicy(
      organizationId,
      SATELLITE_STOCK_WRITE_OFF_KEYS.FNB,
    );
    if (policy?.timingMode) {
      mode = resolveActivePolicyTimingMode(policy, bakuDateKey(new Date()));
    }
  } catch {
    const enabled = await getFnbSetting("stock.consumptionEnabled", { org: organizationId });
    mode = enabled ? "LEGACY_PAY" : "DISABLED";
  }
  if (mode === "DEFAULT") {
    const enabled = await getFnbSetting("stock.consumptionEnabled", { org: organizationId });
    if (!enabled) return "DISABLED";
  }
  const profile = await getFnbOrgProfile(organizationId);
  const nightAuditAvailable = profile.hotelMode === true;
  return resolveEffectiveStockWriteOffTiming({ timingMode: mode, nightAuditAvailable });
}