import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { SignJWT } from "jose";
import {
  clearStaffSessionRevocationsForTests,
  isStaffBearerTokenRevoked,
  isStaffSessionRawTokenRevoked,
  isStaffSessionSidRevoked,
  revokeStaffSessionTokens,
  staffSessionTokenFingerprint,
} from "./staff-session-revocation";

describe("staff-session-revocation (memory)", () => {
  const prevRedisUrl = process.env.REDIS_URL;
  const prevStaffRedis = process.env.STAFF_SESSION_REVOCATION_REDIS_URL;

  beforeEach(() => {
    delete process.env.REDIS_URL;
    delete process.env.STAFF_SESSION_REVOCATION_REDIS_URL;
    clearStaffSessionRevocationsForTests();
  });

  afterEach(() => {
    if (prevRedisUrl === undefined) delete process.env.REDIS_URL;
    else process.env.REDIS_URL = prevRedisUrl;
    if (prevStaffRedis === undefined) {
      delete process.env.STAFF_SESSION_REVOCATION_REDIS_URL;
    } else {
      process.env.STAFF_SESSION_REVOCATION_REDIS_URL = prevStaffRedis;
    }
    clearStaffSessionRevocationsForTests();
  });

  it("revokes by shared session sid across access and refresh shapes", async () => {
    const sid = "11111111-1111-4111-8111-111111111111";
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const secret = new TextEncoder().encode("test-secret-at-least-16-chars");
    const staleAccess = await new SignJWT({ login: "u", role: "ADMIN", fullName: "U", sid })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("user-1")
      .setJti(sid)
      .setExpirationTime(exp)
      .sign(secret);
    const refresh = await new SignJWT({
      typ: "refresh",
      organizationId: "org-1",
      sessionVersion: 0,
      sid,
    })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("user-1")
      .setJti(sid)
      .setExpirationTime(exp)
      .sign(secret);

    await revokeStaffSessionTokens({ accessToken: staleAccess, refreshToken: refresh });
    assert.equal(await isStaffSessionSidRevoked(sid), true);
    assert.equal(await isStaffBearerTokenRevoked(staleAccess), true);
    assert.equal(await isStaffBearerTokenRevoked(refresh), true);
  });

  it("revokes every distinct sid/jti across access and refresh", async () => {
    const accessSid = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const refreshSid = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const secret = new TextEncoder().encode("test-secret-at-least-16-chars");
    const access = await new SignJWT({ login: "u", role: "ADMIN", fullName: "U", sid: accessSid })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("user-1")
      .setJti(accessSid)
      .setExpirationTime(exp)
      .sign(secret);
    const refresh = await new SignJWT({
      typ: "refresh",
      organizationId: "org-1",
      sessionVersion: 0,
      sid: refreshSid,
    })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("user-1")
      .setJti(refreshSid)
      .setExpirationTime(exp)
      .sign(secret);

    await revokeStaffSessionTokens({ accessToken: access, refreshToken: refresh });
    assert.equal(await isStaffSessionSidRevoked(accessSid), true);
    assert.equal(await isStaffSessionSidRevoked(refreshSid), true);
  });

  it("revokes legacy tokens without sid by fingerprint", async () => {
    const legacy = "legacy.jwt.without.sid";
    const hash = staffSessionTokenFingerprint(legacy);
    assert.equal(await isStaffSessionRawTokenRevoked(legacy), false);
    const { revokeStaffSessionTokenHash } = await import("./staff-session-revocation");
    await revokeStaffSessionTokenHash(hash, Date.now() + 60_000);
    assert.equal(await isStaffSessionRawTokenRevoked(legacy), true);
  });
});