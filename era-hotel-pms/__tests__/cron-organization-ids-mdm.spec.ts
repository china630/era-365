jest.mock("@era/satellite-kit", () => ({
  fetchPoolOrganizationIdsFromOrch: jest.fn(async () => ["orch-hotel-org"]),
}));

jest.mock("@/lib/mdm-linked-organization-ids", () => ({
  discoverHotelOrganizationIdsFromGuests: jest.fn(async () => [
    "guest-local-org",
    "orch-hotel-org",
  ]),
}));

import { fetchPoolOrganizationIdsFromOrch } from "@era/satellite-kit";
import { discoverHotelOrganizationIdsFromGuests } from "@/lib/mdm-linked-organization-ids";
import { fetchHotelPoolOrganizationIds } from "@/lib/cron-organization-ids";

describe("fetchHotelPoolOrganizationIds MDM backfill safety", () => {
  it("merges orch registry with local guest MDM org ids", async () => {
    const ids = await fetchHotelPoolOrganizationIds();
    expect(ids.sort()).toEqual(["guest-local-org", "orch-hotel-org"].sort());
    expect(fetchPoolOrganizationIdsFromOrch).toHaveBeenCalled();
    expect(discoverHotelOrganizationIdsFromGuests).toHaveBeenCalled();
  });
});