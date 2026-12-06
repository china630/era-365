import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { signAgencySession } from "./agency-session";
import { signBuyerSession } from "./buyer-session";

const agency = {
  sub: "u1",
  email: "a@example.test",
  fullName: "A",
  organizationId: "o1",
  agencyId: "ag1",
  actor: "agency" as const,
};
const buyer = {
  sub: "u1",
  email: "b@example.test",
  fullName: "B",
  organizationId: "o1",
  counterpartyId: "c1",
  actor: "buyer" as const,
};
const PLACEHOLDERS = [
  "CHANGE_ME_generate_with_openssl_rand_hex_32",
  "change-me-min-32-chars-for-satellites",
];
const REAL = "k7Qp2vXw9LmZr4TnB8cYd1HsJf6GaUe0";

describe("session secrets reject placeholders in production", () => {
  const saved = { ...process.env };
  afterEach(() => {
    for (const k of ["NODE_ENV", "AUTH_JWT_SECRET", "ERA_JWT_SECRET"]) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  for (const p of PLACEHOLDERS) {
    it(`agency session: production rejects ${p}`, async () => {
      process.env.NODE_ENV = "production";
      process.env.AUTH_JWT_SECRET = p;
      await assert.rejects(() => signAgencySession(agency), /placeholder/);
    });
    it(`buyer session: production rejects ${p}`, async () => {
      process.env.NODE_ENV = "production";
      process.env.AUTH_JWT_SECRET = p;
      await assert.rejects(() => signBuyerSession(buyer), /placeholder/);
    });
  }

  it("production accepts a real secret", async () => {
    process.env.NODE_ENV = "production";
    process.env.AUTH_JWT_SECRET = REAL;
    assert.equal(typeof (await signAgencySession(agency)), "string");
    assert.equal(typeof (await signBuyerSession(buyer)), "string");
  });

  it("non-production keeps working with a compose placeholder (local dev)", async () => {
    process.env.NODE_ENV = "development";
    process.env.AUTH_JWT_SECRET = PLACEHOLDERS[1];
    assert.equal(typeof (await signAgencySession(agency)), "string");
  });
});
