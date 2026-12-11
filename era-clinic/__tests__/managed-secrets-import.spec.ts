import { MANAGED_SECRET_NAMES, resetManagedSecretsForTests } from "@era/satellite-kit/secrets";

jest.mock("../nest/bridge", () => ({
  nestHeader: () => null,
  withClinicHttp: async (_req: unknown, fn: () => Promise<unknown>) => fn(),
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

  it("loads clinic controllers that read secrets only when handling a request", async () => {
    await expect(
      import("../nest/native/controllers/integration_settlement-confirmed.controller"),
    ).resolves.toBeTruthy();
    await expect(
      import("../nest/native/controllers/internal_v1_procedure-validate.controller"),
    ).resolves.toBeTruthy();
  });
});
