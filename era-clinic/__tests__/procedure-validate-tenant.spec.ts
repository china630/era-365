import { HttpException } from "@nestjs/common";
import { resolveProcedureValidateOrganizationId } from "@/lib/procedure-validate-org";
import { clearClinicPoolCacheForTests, seedClinicPoolCacheForTests } from "@/lib/clinic-pool-tenant";

jest.mock("@/lib/cron-organization-ids", () => ({
  fetchClinicPoolOrganizationIds: jest.fn(async () => [
    "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  ]),
}));

jest.mock("@era/satellite-kit", () => {
  const actual = jest.requireActual("@era/satellite-kit");
  return {
    ...actual,
    listCronOrganizationIds: jest.fn(async (fetch: () => Promise<string[]>) => fetch()),
  };
});

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("procedure-validate organization resolution", () => {
  afterEach(() => {
    clearClinicPoolCacheForTests();
  });

  it("requires organizationId when multiple orgs in pool and none provided", async () => {
    await expect(resolveProcedureValidateOrganizationId(undefined, null)).rejects.toMatchObject({
      status: 400,
    });
  });

  it("accepts explicit organizationId in pool", async () => {
    const id = await resolveProcedureValidateOrganizationId(ORG_A, null);
    expect(id).toBe(ORG_A);
  });

  it("uses sole pool member when organizationId omitted (Nafta compat)", async () => {
    const { fetchClinicPoolOrganizationIds } = jest.requireMock("@/lib/cron-organization-ids");
    fetchClinicPoolOrganizationIds.mockResolvedValueOnce([ORG_A]);
    clearClinicPoolCacheForTests();
    const id = await resolveProcedureValidateOrganizationId(undefined, null);
    expect(id).toBe(ORG_A);
  });

  it("rejects organizationId not in pool", async () => {
    await expect(
      resolveProcedureValidateOrganizationId("cccccccc-cccc-4ccc-8ccc-cccccccccccc", null),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("uses stale pool cache when orch fetch fails", async () => {
    seedClinicPoolCacheForTests([ORG_B]);
    const { fetchClinicPoolOrganizationIds } = jest.requireMock("@/lib/cron-organization-ids");
    fetchClinicPoolOrganizationIds.mockRejectedValueOnce(new Error("orch down"));
    const id = await resolveProcedureValidateOrganizationId(ORG_B, null);
    expect(id).toBe(ORG_B);
  });
});