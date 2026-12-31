import {
  resolveSatelliteStockWriteOffTiming,
  SATELLITE_STOCK_WRITE_OFF_KEYS,
} from "@era/satellite-kit";
import type { ResolvedSatelliteStockTiming } from "@era/satellite-kit";

/** Hotel org always runs night audit; legacy clients keep day-document qty lines (§28.3.5). */
export async function resolveHotelStockWriteOffTiming(
  organizationId: string,
): Promise<{
  effective: ResolvedSatelliteStockTiming;
  hasOrchestratorPolicy: boolean;
}> {
  return resolveSatelliteStockWriteOffTiming({
    organizationId,
    satelliteKey: SATELLITE_STOCK_WRITE_OFF_KEYS.HOTEL,
    nightAuditAvailable: true,
    legacyWithoutPolicy: () => "NIGHT_AUDIT",
  });
}