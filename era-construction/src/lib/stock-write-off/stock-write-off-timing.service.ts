import {
  resolveSatelliteStockWriteOffTiming,
  SATELLITE_STOCK_WRITE_OFF_KEYS,
} from "@era/satellite-kit";
import type { ResolvedSatelliteStockTiming } from "@era/satellite-kit";

/** Materials path is finance journals only today; policy shell for PR 6b (ADR 25.7). */
export async function resolveConstructionStockWriteOffTiming(organizationId: string): Promise<{
  effective: ResolvedSatelliteStockTiming;
  hasOrchestratorPolicy: boolean;
}> {
  return resolveSatelliteStockWriteOffTiming({
    organizationId,
    satelliteKey: SATELLITE_STOCK_WRITE_OFF_KEYS.CONSTRUCTION,
    nightAuditAvailable: false,
    legacyWithoutPolicy: () => "DISABLED",
  });
}