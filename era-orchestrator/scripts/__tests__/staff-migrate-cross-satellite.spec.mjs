import { describe, it } from "node:test";
import assert from "node:assert/strict";

describe("cross-satellite new-staff alias key", () => {
  it("detects duplicate login claims in the same preflight map", () => {
    const seen = new Map();
    const claims = [
      {
        organizationId: "o1",
        kind: "LOGIN",
        normalizedValue: "dup",
        satelliteKey: "a",
        satelliteUserId: "1",
      },
      {
        organizationId: "o1",
        kind: "LOGIN",
        normalizedValue: "dup",
        satelliteKey: "b",
        satelliteUserId: "2",
      },
    ];
    const conflicts = [];
    for (const claim of claims) {
      const aliasKey = `${claim.organizationId}|${claim.kind}|${claim.normalizedValue}`;
      const prior = seen.get(aliasKey);
      if (prior) {
        conflicts.push(`${prior.satelliteKey} vs ${claim.satelliteKey}`);
      } else {
        seen.set(aliasKey, claim);
      }
    }
    assert.equal(conflicts.length, 1);
  });
});