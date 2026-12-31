const runtimeConfigMock = jest.fn(() => ({ deploymentTopology: "DEDICATED" }));

jest.mock("@era/satellite-kit", () => {
  const tenant = jest.requireActual(
    "../../../../packages/satellite-kit/dist/tenancy/satellite-tenant-context.js",
  );
  return {
    ...tenant,
    isSharedDeploymentTopology: () => runtimeConfigMock().deploymentTopology === "SHARED",
    enterSingleOrganizationTenantIfNeeded: jest.fn(() => undefined),
    satelliteRuntimeConfig: () => runtimeConfigMock(),
    enterSatelliteTenant: tenant.enterSatelliteTenant,
    runWithSatelliteTenant: tenant.runWithSatelliteTenant,
  };
});

import { BadRequestException } from "@nestjs/common";
import { lastValueFrom, of } from "rxjs";
import { resolveSatelliteTenantOrgId } from "@era/satellite-kit/tenancy/satellite-tenant-context";
import { BankRequestTenantInterceptor } from "../src/common/bank-request-tenant.interceptor";

function mockContext(headers: Record<string, string>, url = "/api/v1/test") {
  return {
    switchToHttp: () => ({
      getRequest: () => ({
        headers,
        originalUrl: url,
      }),
    }),
  };
}

describe("BankRequestTenantInterceptor", () => {
  const interceptor = new BankRequestTenantInterceptor();

  beforeEach(() => {
    runtimeConfigMock.mockReturnValue({ deploymentTopology: "DEDICATED" });
  });

  it("SHARED without X-Organization-Id is fail-closed", () => {
    runtimeConfigMock.mockReturnValue({ deploymentTopology: "SHARED" });
    expect(() =>
      interceptor.intercept(
        mockContext({}) as never,
        { handle: () => of({ ok: true }) },
      ),
    ).toThrow(BadRequestException);
  });

  it("runs handler under tenant ALS when header is present", async () => {
    runtimeConfigMock.mockReturnValue({ deploymentTopology: "SHARED" });
    let seenInHandler: string | undefined;
    const result = await lastValueFrom(
      interceptor.intercept(mockContext({ "x-organization-id": "org-a" }) as never, {
        handle: () => {
          seenInHandler = resolveSatelliteTenantOrgId();
          return of({ ok: true });
        },
      }),
    );
    expect(result).toEqual({ ok: true });
    expect(seenInHandler).toBe("org-a");
  });
});