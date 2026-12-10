describe("pii-crypto resolveKey fail-closed", () => {
  const prevEnv = process.env.NODE_ENV;
  const prevPii = process.env.PII_ENCRYPTION_KEY;
  const prevJwt = process.env.JWT_SECRET;

  afterEach(() => {
    process.env.NODE_ENV = prevEnv;
    if (prevPii === undefined) delete process.env.PII_ENCRYPTION_KEY;
    else process.env.PII_ENCRYPTION_KEY = prevPii;
    if (prevJwt === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevJwt;
    jest.resetModules();
  });

  it("throws in production when the snapshot has no key, even if env is set", async () => {
    jest.resetModules();
    process.env.PII_ENCRYPTION_KEY = "env-must-not-win";
    process.env.JWT_SECRET = "should-not-be-used";
    process.env.NODE_ENV = "production";
    const mod = await import("./pii-crypto.util");
    expect(() => mod.encryptText("x")).toThrow(/required in production/);
  });

  it("encrypts in production from the snapshot", async () => {
    jest.resetModules();
    process.env.NODE_ENV = "test";
    const secrets = await import("@era/satellite-kit/secrets");
    secrets.replaceManagedSecretsSnapshot(
      new Map([
        [
          "PII_ENCRYPTION_KEY",
          {
            value: "snapshot-pii-encryption-key-32b!!",
            previous: null,
            previousValidUntilMs: null,
            rotatedAt: null,
          },
        ],
      ]),
    );
    delete process.env.PII_ENCRYPTION_KEY;
    process.env.NODE_ENV = "production";
    const mod = await import("./pii-crypto.util");
    expect(mod.encryptText("Ada").startsWith("v2:")).toBe(true);
    process.env.NODE_ENV = "test";
    secrets.resetManagedSecretsForTests();
  });
});
