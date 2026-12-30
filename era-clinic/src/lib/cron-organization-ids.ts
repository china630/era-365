import { fetchPoolOrganizationIdsFromOrch } from "@era/satellite-kit/integration/fetch-pool-organization-ids";

export function fetchClinicPoolOrganizationIds(): Promise<string[]> {
  return fetchPoolOrganizationIdsFromOrch({
    satelliteKey: "industry_clinic",
  });
}
