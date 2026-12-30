import { HttpException } from "@nestjs/common";
import { satelliteRuntimeConfig } from "@era/satellite-kit";
import { resolveProcedureValidateOrganizationId } from "@/lib/procedure-validate-org";

jest.mock("@era/satellite-kit", () => {
  const actual = jest.requireActual("@era/satellite-kit");
  return {
    ...actual,
    satelliteRuntimeConfig: jest.fn(() => ({ deploymentTopology: "SHARED" })),
    resolveSatelliteOrganizationId: jest.fn(),
  };
});

describe("procedure-validate organization resolution", () => {
  it("requires organizationId in SHARED when not provided", () => {
    try {
      resolveProcedureValidateOrganizationId(undefined, null);
      throw new Error("expected throw");
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(400);
    }
  });

  it("accepts explicit organizationId in SHARED", () => {
    const org = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const id = resolveProcedureValidateOrganizationId(org, null);
    expect(id).toBe(org);
  });

  it("falls back in dedicated mode", () => {
    (satelliteRuntimeConfig as jest.Mock).mockReturnValueOnce({ deploymentTopology: "DEDICATED" });
    const { resolveSatelliteOrganizationId } = jest.requireMock("@era/satellite-kit");
    resolveSatelliteOrganizationId.mockReturnValueOnce({
      organizationId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      source: "bind",
    });
    const id = resolveProcedureValidateOrganizationId(undefined, null);
    expect(id).toBe("cccccccc-cccc-4ccc-8ccc-cccccccccccc");
  });
});