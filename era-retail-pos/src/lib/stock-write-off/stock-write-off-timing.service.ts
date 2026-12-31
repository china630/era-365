import {
  resolveSatelliteStockWriteOffTiming,
  SATELLITE_STOCK_WRITE_OFF_KEYS,
} from "@era/satellite-kit";
import type { ResolvedSatelliteStockTiming } from "@era/satellite-kit";

/** Existing clients: sale completed event at pay time; no orchestrator row yet (§28.3.5). */
export async function resolveRetailStockWriteOffTiming(organizationId: string): Promise<{
  effective: ResolvedSatelliteStockTiming;
  hasOrchestratorPolicy: boolean;
}> {
  return resolveSatelliteStockWriteOffTiming({
    organizationId,
    satelliteKey: SATELLITE_STOCK_WRITE_OFF_KEYS.RETAIL,
    nightAuditAvailable: false,
    legacyWithoutPolicy: () => "LEGACY_PAY",
  });
}