import { fetchPoolOrganizationIdsFromOrch } from "@era/satellite-kit";
import { discoverClinicOrganizationIdsFromPatientRefs } from "@/lib/mdm-linked-organization-ids";

function mergeOrgIds(...lists: string[][]): string[] {
  return [...new Set(lists.flat().map((s) => s.trim()).filter(Boolean))];
}

export async function fetchClinicPoolOrganizationIds(): Promise<string[]> {
  const [fromOrch, fromDb] = await Promise.all([
    fetchPoolOrganizationIdsFromOrch({
      satelliteKey: "industry_clinic",
    }).catch(() => [] as string[]),
    discoverClinicOrganizationIdsFromPatientRefs(),
  ]);
  return mergeOrgIds(fromOrch, fromDb);
}
