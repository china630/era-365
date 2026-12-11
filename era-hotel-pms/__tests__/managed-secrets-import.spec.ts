import { MANAGED_SECRET_NAMES, resetManagedSecretsForTests } from "@era/satellite-kit/secrets";

/**
 * Next and Nest evaluate these modules before bootManagedSecrets() resolves.
 * A top-level getSecret throws in production while the snapshot is still empty.
 */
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

  it("loads hotel modules that used to read secrets at import", async () => {
    await expect(import("../src/lib/services/card-auth.service")).resolves.toBeTruthy();
    await expect(import("../src/lib/services/folio-settlement.service")).resolves.toBeTruthy();
    await expect(import("../src/lib/integration/clinic-procedure-validate")).resolves.toBeTruthy();
    await expect(import("../src/lib/licensing/client")).resolves.toBeTruthy();
  });
});
