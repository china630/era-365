import fs from "node:fs";
import path from "node:path";
import { replaceManagedSecretsSnapshot, resetManagedSecretsForTests } from "@era/satellite-kit/secrets";
import { signDboSessionCookie, verifyDboSessionCookie } from "../lib/dbo-session-cookie";

const REAL = "unit-test-bank-dbo-jwt-secret-value"; // secrets-scan:allow test fixture

function restore(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

describe("BANK_DBO_JWT_SECRET", () => {
  const prevNode = process.env.NODE_ENV;
  const prevBank = process.env.BANK_DBO_JWT_SECRET;
  const prevLegacy = process.env.DBO_JWT_SECRET;

  afterEach(() => {
    resetManagedSecretsForTests();
    restore("NODE_ENV", prevNode);
    restore("BANK_DBO_JWT_SECRET", prevBank);
    restore("DBO_JWT_SECRET", prevLegacy);
  });

  it("does not accept DBO_JWT_SECRET when BANK_DBO_JWT_SECRET is unset", async () => {
    process.env.NODE_ENV = "production";
    delete process.env.BANK_DBO_JWT_SECRET;
    process.env.DBO_JWT_SECRET = REAL;
    await expect(
      signDboSessionCookie({
        sessionId: "s1",
        customerId: "c1",
        channel: "RETAIL",
        organizationId: "00000000-0000-4000-8000-000000000001",
        exp: Math.floor(Date.now() / 1000) + 60,
      }),
    ).rejects.toThrow(/BANK_DBO_JWT_SECRET/);
  });

  it("rejects a placeholder in production", async () => {
    process.env.NODE_ENV = "production";
    delete process.env.BANK_DBO_JWT_SECRET;
    replaceManagedSecretsSnapshot(
      new Map([
        [
          "BANK_DBO_JWT_SECRET",
          {
            value: "change-me-not-a-real-secret",
            previous: null,
            previousValidUntilMs: null,
            rotatedAt: null,
          },
        ],
      ]),
    );
    await expect(
      signDboSessionCookie({
        sessionId: "s1",
        customerId: "c1",
        channel: "RETAIL",
        organizationId: "00000000-0000-4000-8000-000000000001",
        exp: Math.floor(Date.now() / 1000) + 60,
      }),
    ).rejects.toThrow(/must not be a placeholder/);
  });

  it("signs and verifies with BANK_DBO_JWT_SECRET", async () => {
    process.env.NODE_ENV = "production";
    delete process.env.BANK_DBO_JWT_SECRET;
    replaceManagedSecretsSnapshot(
      new Map([
        [
          "BANK_DBO_JWT_SECRET",
          {
            value: REAL,
            previous: null,
            previousValidUntilMs: null,
            rotatedAt: null,
          },
        ],
      ]),
    );
    delete process.env.DBO_JWT_SECRET;
    const exp = Math.floor(Date.now() / 1000) + 60;
    const orgId = "00000000-0000-4000-8000-000000000002";
    const token = await signDboSessionCookie({
      sessionId: "s1",
      customerId: "c1",
      channel: "CORPORATE",
      organizationId: orgId,
      exp,
    });
    await expect(verifyDboSessionCookie(token)).resolves.toMatchObject({
      sessionId: "s1",
      customerId: "c1",
      channel: "CORPORATE",
      organizationId: orgId,
      exp,
    });
  });
});

describe("compose JWT wiring", () => {
  const root = path.resolve(__dirname, "../..");

  it("does not keep a DBO_JWT_SECRET fallback", () => {
    for (const file of ["docker-compose.yml", "docker-compose.prod.yml"]) {
      const text = fs.readFileSync(path.join(root, file), "utf8");
      expect(text).not.toMatch(/\$\{DBO_JWT_SECRET/);
      expect(text).not.toMatch(/^\s*DBO_JWT_SECRET\s*:/m);
    }
    const prod = fs.readFileSync(path.join(root, "docker-compose.prod.yml"), "utf8");
    expect(prod).not.toContain("BANK_DBO_JWT_SECRET:");
  });
});
