import { MANAGED_SECRET_NAMES, resetManagedSecretsForTests } from "@era/satellite-kit/secrets";

jest.mock("@era/satellite-kit", () => ({
  getSatelliteTenantContext: () => undefined,
  satelliteOrganizationId: () => "",
}));

describe("managed secret modules import before boot", () => {
  const previousEnv = process.env.NODE_ENV;

  beforeEach(() => {
    process.env.NODE_ENV = "production";
    for (const name of MANAGED_SECRET_NAMES) delete process.env[name];
    resetManagedSecretsForTests();
  });

  afterEach(() => {
    process.env.NODE_ENV = previousEnv;
    resetManagedSecretsForTests();
  });

  it("loads the bank-core client without reading BANK_CORE_SERVICE_TOKEN", async () => {
    await expect(import("../lib/engine-dbo-client")).resolves.toBeTruthy();
  });
});
