import { fetchPoolOrganizationIdsFromOrch } from "@era/satellite-kit";
import { discoverHotelOrganizationIdsFromGuests } from "@/lib/mdm-linked-organization-ids";

function mergeOrgIds(...lists: string[][]): string[] {
  return [...new Set(lists.flat().map((s) => s.trim()).filter(Boolean))];
}

/** Public base URL of this hotel process (matches SatelliteEndpoint.baseUrl on orch). */
export function hotelPublicBaseUrl(): string {
  return (
    process.env.ERA_PUBLIC_BASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    // SatelliteEndpoint.baseUrl on orch for Nafta (not hotel.era-365.online).
    "https://hotel-pms.era-365.online"
  ).replace(/\/$/, "");
}

/** Orch SoR pool members plus local MDM-linked guest orgs (registry miss-safe). */
export async function fetchHotelPoolOrganizationIds(): Promise<string[]> {
  const [fromOrch, fromDb] = await Promise.all([
    fetchPoolOrganizationIdsFromOrch({
      satelliteKey: "industry_hotel_pms",
      baseUrl: hotelPublicBaseUrl(),
    }).catch(() => [] as string[]),
    discoverHotelOrganizationIdsFromGuests(),
  ]);
  return mergeOrgIds(fromOrch, fromDb);
}
