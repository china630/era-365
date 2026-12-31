import type { StockWriteOffTimingMode } from "@era/contracts";
import { bakuDateKey } from "../time/baku";
import { fetchStockWriteOffPolicy } from "./orchestrator-policy.client";
import {
  resolveActivePolicyTimingMode,
  resolveEffectiveStockWriteOffTiming,
  type StockWriteOffTimingContext,
} from "./timing";

export type ResolvedSatelliteStockTiming = Exclude<StockWriteOffTimingMode, "DEFAULT">;

/**
 * Shared orchestrator policy read + §28.3.6 pending effective date.
 * When orchestrator has no row, `legacyWithoutPolicy` preserves pre-SSOT behavior (§28.3.5).
 */
export async function resolveSatelliteStockWriteOffTiming(input: {
  organizationId: string;
  satelliteKey: string;
  nightAuditAvailable: boolean;
  legacyWithoutPolicy: () => Promise<ResolvedSatelliteStockTiming> | ResolvedSatelliteStockTiming;
}): Promise<{
  effective: ResolvedSatelliteStockTiming;
  hasOrchestratorPolicy: boolean;
}> {
  let mode: StockWriteOffTimingMode | null = null;
  let hasOrchestratorPolicy = false;
  try {
    const policy = await fetchStockWriteOffPolicy(input.organizationId, input.satelliteKey);
    if (!policy) {
      return {
        effective: await Promise.resolve(input.legacyWithoutPolicy()),
        hasOrchestratorPolicy: false,
      };
    }
    hasOrchestratorPolicy = true;
    mode = resolveActivePolicyTimingMode(policy, bakuDateKey(new Date()));
  } catch {
    return {
      effective: await Promise.resolve(input.legacyWithoutPolicy()),
      hasOrchestratorPolicy: false,
    };
  }
  const ctx: StockWriteOffTimingContext = {
    timingMode: mode,
    nightAuditAvailable: input.nightAuditAvailable,
  };
  return {
    effective: resolveEffectiveStockWriteOffTiming(ctx),
    hasOrchestratorPolicy,
  };
}