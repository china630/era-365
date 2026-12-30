jest.mock("@era/satellite-kit", () => ({
  fetchPoolOrganizationIdsFromOrch: jest.fn(async () => ["orch-org-1"]),
}));

jest.mock("@/lib/mdm-linked-organization-ids", () => ({
  discoverClinicOrganizationIdsFromPatientRefs: jest.fn(async () => [
    "local-org-from-patient-ref",
    "orch-org-1",
  ]),
}));

import { fetchPoolOrganizationIdsFromOrch } from "@era/satellite-kit";
import { discoverClinicOrganizationIdsFromPatientRefs } from "@/lib/mdm-linked-organization-ids";
import { fetchClinicPoolOrganizationIds } from "@/lib/cron-organization-ids";

describe("fetchClinicPoolOrganizationIds MDM backfill safety", () => {
  it("merges orch registry with local MDM-linked org ids", async () => {
    const ids = await fetchClinicPoolOrganizationIds();
    expect(ids.sort()).toEqual(["local-org-from-patient-ref", "orch-org-1"].sort());
    expect(fetchPoolOrganizationIdsFromOrch).toHaveBeenCalled();
    expect(discoverClinicOrganizationIdsFromPatientRefs).toHaveBeenCalled();
  });
});