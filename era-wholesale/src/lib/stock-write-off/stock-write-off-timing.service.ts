import {
  resolveSatelliteStockWriteOffTiming,
  SATELLITE_STOCK_WRITE_OFF_KEYS,
} from "@era/satellite-kit";
import type { ResolvedSatelliteStockTiming } from "@era/satellite-kit";

/** No automatic qty write-off on master; reserve orchestrator policy for future queue (ADR 25.7). */
export async function resolveWholesaleStockWriteOffTiming(organizationId: string): Promise<{
  effective: ResolvedSatelliteStockTiming;
  hasOrchestratorPolicy: boolean;
}> {
  return resolveSatelliteStockWriteOffTiming({
    organizationId,
    satelliteKey: SATELLITE_STOCK_WRITE_OFF_KEYS.WHOLESALE,
    nightAuditAvailable: false,
    legacyWithoutPolicy: () => "DISABLED",
  });
}