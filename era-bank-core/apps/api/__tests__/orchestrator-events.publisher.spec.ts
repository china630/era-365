const resolveOrgBind = jest.fn(() => ({
  organizationId: "dedicated-org-1",
  source: "bind" as const,
}));

jest.mock("../src/common/bank-org.config", () => ({
  isSharedBankProcess: jest.fn(() => false),
}));

jest.mock("@era/satellite-kit", () => {
  const tenant = jest.requireActual(
    "../../../../packages/satellite-kit/dist/tenancy/satellite-tenant-context.js",
  );
  return {
    getSatelliteTenantContext: tenant.getSatelliteTenantContext,
    runWithSatelliteTenant: tenant.runWithSatelliteTenant,
    resolveSatelliteOrganizationId: (...args: unknown[]) => resolveOrgBind(...args),
  };
});

jest.mock("@nestjs/config", () => ({
  ConfigService: class {
    get(key: string) {
      if (key === "CONTROL_PLANE_URL") return "http://127.0.0.1:4000";
      if (key === "SATELLITE_EVENT_SERVICE_TOKEN") return "";
      return undefined;
    }
  },
}));

import { runWithSatelliteTenant } from "@era/satellite-kit/tenancy/satellite-tenant-context";
import { isSharedBankProcess } from "../src/common/bank-org.config";
import { OrchestratorEventsPublisher } from "../src/integration/orchestrator-events.publisher";

describe("OrchestratorEventsPublisher.resolveOrganizationIdForPublish", () => {
  let publisher: OrchestratorEventsPublisher;

  beforeEach(() => {
    (isSharedBankProcess as jest.Mock).mockReturnValue(false);
    resolveOrgBind.mockReturnValue({
      organizationId: "dedicated-org-1",
      source: "bind",
    });
    publisher = new OrchestratorEventsPublisher({
      get: () => undefined,
    } as never);
  });

  it("prefers request ALS over process bind", () => {
    const fromAls = runWithSatelliteTenant(
      { organizationId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
      () => publisher.resolveOrganizationIdForPublish(),
    );
    expect(fromAls).toBe("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    expect(resolveOrgBind).not.toHaveBeenCalled();
  });

  it("uses process bind on DEDICATED when ALS is empty", () => {
    expect(publisher.resolveOrganizationIdForPublish()).toBe("dedicated-org-1");
  });

});