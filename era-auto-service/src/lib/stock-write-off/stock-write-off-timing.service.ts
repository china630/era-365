import {
  resolveSatelliteStockWriteOffTiming,
  SATELLITE_STOCK_WRITE_OFF_KEYS,
} from "@era/satellite-kit";
import type { ResolvedSatelliteStockTiming } from "@era/satellite-kit";

/** Parts on work orders post finance journals only today; policy shell for PR 6b. */
export async function resolveAutoServiceStockWriteOffTiming(organizationId: string): Promise<{
  effective: ResolvedSatelliteStockTiming;
  hasOrchestratorPolicy: boolean;
}> {
  return resolveSatelliteStockWriteOffTiming({
    organizationId,
    satelliteKey: SATELLITE_STOCK_WRITE_OFF_KEYS.AUTO,
    nightAuditAvailable: false,
    legacyWithoutPolicy: () => "DISABLED",
  });
}