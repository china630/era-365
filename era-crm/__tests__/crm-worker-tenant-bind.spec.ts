/**
 * DEDICATED worker org resolution must not cache; bind changes apply on every call.
 */
const ORG_A = "11111111-1111-4111-8111-111111111111";
const ORG_B = "22222222-2222-4222-8222-222222222222";

const runtimeTopo = { deploymentTopology: "DEDICATED" as "DEDICATED" | "SHARED" };
let boundOrg: string | null = ORG_A;

jest.mock("@era/satellite-kit", () => ({
  fetchPoolOrganizationIdsFromOrch: jest.fn(),
  listCronOrganizationIds: jest.fn(),
  runWithSatelliteTenant: jest.fn(),
  satelliteRuntimeConfig: () => ({ deploymentTopology: runtimeTopo.deploymentTopology }),
}));

jest.mock("@era/satellite-kit/tenancy/boot", () => {
  const actual = jest.requireActual<typeof import("@era/satellite-kit/tenancy/boot")>(
    "@era/satellite-kit/tenancy/boot",
  );
  return {
    ...actual,
    resolveSatelliteOrganizationId: () => {
      if (!boundOrg) {
        throw new actual.SatelliteOrganizationUnboundError(
          "Satellite organization is not bound",
        );
      }
      return { organizationId: boundOrg };
    },
  };
});

import { SatelliteOrganizationUnboundError } from "@era/satellite-kit/tenancy/boot";
import {
  listCrmIntegrationWorkerOrganizationIds,
  resolveCrmIntegrationWorkerOrganizations,
} from "@/lib/integrations/worker-tenant";

beforeEach(() => {
  runtimeTopo.deploymentTopology = "DEDICATED";
  boundOrg = ORG_A;
});

describe("DEDICATED worker organization list", () => {
  it("returns B immediately after rebind from A", async () => {
    expect(await listCrmIntegrationWorkerOrganizationIds()).toEqual([ORG_A]);
    boundOrg = ORG_B;
    expect(await listCrmIntegrationWorkerOrganizationIds()).toEqual([ORG_B]);
  });

  it("throws when the process bind is cleared", async () => {
    boundOrg = null;
    await expect(resolveCrmIntegrationWorkerOrganizations()).rejects.toBeInstanceOf(
      SatelliteOrganizationUnboundError,
    );
  });
});