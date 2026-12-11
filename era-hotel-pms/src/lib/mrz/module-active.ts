import { IndustryModuleInactiveError } from "@era/satellite-kit";
import { requireHotelModule } from "@/lib/hotel-module-gate";
import { HOTEL_PASSPORT_SCAN_MODULE } from "@/lib/mrz/scan-access";

/** True only when the paid passport-scan module is active for this org. */
export async function isPassportScanModuleActive(organizationId: string): Promise<boolean> {
  try {
    await requireHotelModule(HOTEL_PASSPORT_SCAN_MODULE, organizationId);
    return true;
  } catch (err) {
    if (err instanceof IndustryModuleInactiveError) return false;
    throw err;
  }
}
