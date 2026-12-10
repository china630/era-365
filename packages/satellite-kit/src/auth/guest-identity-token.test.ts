import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  guestIdentityAcceptsSsoPrevious,
  signGuestIdentityToken,
  verifyGuestIdentityToken,
} from "./guest-identity-token";
import { replaceManagedSecretsSnapshot, resetManagedSecretsForTests } from "../secrets/read";

const DEDICATED = "guest-identity-test-secret-32chars!!"; // secrets-scan:allow test fixture ERA_GUEST_IDENTITY_SECRET
const SSO = "sso-shared-test-secret-32chars!!!!"; // secrets-scan:allow test fixture ERA_SSO_SHARED_SECRET

const envKeys = [
  "ERA_GUEST_QR_SECRET",
  "ERA_GUEST_IDENTITY_SECRET",
  "ERA_SSO_SHARED_SECRET",
  "ERA_GUEST_IDENTITY_ACCEPT_SSO",
  "NODE_ENV",
  "ERA_ENV",
] as const;

const saved = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));

afterEach(() => {
  const node = process.env.NODE_ENV;
  process.env.NODE_ENV = "test";
  resetManagedSecretsForTests();
  process.env.NODE_ENV = node;
  for (const key of envKeys) {
    const value = saved[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

function publishQr(value: string) {
  const node = process.env.NODE_ENV;
  process.env.NODE_ENV = "test";
  replaceManagedSecretsSnapshot(
    new Map([
      [
        "ERA_GUEST_QR_SECRET",
        { value, previous: null, previousValidUntilMs: null, rotatedAt: null },
      ],
    ]),
  );
  process.env.NODE_ENV = node;
}

function future(): number {
  return Math.floor(Date.now() / 1000) + 3600;
}

describe("guest identity token", () => {
  it("signs with the managed guest QR secret and does not accept SSO unless the window is open", () => {
    publishQr(DEDICATED);
    process.env.NODE_ENV = "production";
    delete process.env.ERA_GUEST_IDENTITY_SECRET;
    process.env.ERA_SSO_SHARED_SECRET = SSO;
    delete process.env.ERA_GUEST_IDENTITY_ACCEPT_SSO;
    const token = signGuestIdentityToken("person-1", future());
    assert.deepEqual(verifyGuestIdentityToken(token)?.globalPersonId, "person-1");
    const legacy = signGuestIdentityToken("person-1", future(), SSO);
    assert.equal(verifyGuestIdentityToken(legacy), null);
    process.env.ERA_GUEST_IDENTITY_ACCEPT_SSO = "1";
    assert.equal(verifyGuestIdentityToken(legacy)?.globalPersonId, "person-1");
  });

  it("honours until: and refuses a closed window", () => {
    const past = new Date("2020-01-01T00:00:00.000Z");
    const futureDate = new Date("2099-01-01T00:00:00.000Z");
    process.env.ERA_GUEST_IDENTITY_ACCEPT_SSO = "until:2026-06-01T00:00:00.000Z";
    assert.equal(guestIdentityAcceptsSsoPrevious(past), true);
    assert.equal(guestIdentityAcceptsSsoPrevious(futureDate), false);
    process.env.ERA_GUEST_IDENTITY_ACCEPT_SSO = "0";
    assert.equal(guestIdentityAcceptsSsoPrevious(past), false);
  });

  it("fails closed in production when the dedicated secret is missing", () => {
    process.env.NODE_ENV = "production";
    delete process.env.ERA_GUEST_QR_SECRET;
    delete process.env.ERA_GUEST_IDENTITY_SECRET;
    process.env.ERA_SSO_SHARED_SECRET = SSO;
    process.env.ERA_GUEST_IDENTITY_ACCEPT_SSO = "1";
    assert.throws(() => signGuestIdentityToken("person-1", future()), /required in production/);
    const legacy = signGuestIdentityToken("person-1", future(), SSO);
    assert.equal(verifyGuestIdentityToken(legacy)?.globalPersonId, "person-1");
  });
});
