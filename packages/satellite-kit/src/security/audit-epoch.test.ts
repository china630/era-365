import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LEGACY_KEY_ID } from "./pii-keyring";
import { computeAuditHash, type AuditHashPayload } from "./audit-hash";
import {
  assertEpochOpenAllowed,
  loadAuditHashRing,
  verifyAuditChainSegment,
  type AuditChainRecord,
} from "./audit-epoch";

const OLD = "test-audit-hash-secret-min-32-chars"; // secrets-scan:allow test fixture AUDIT_HASH_SECRET
const NEXT = "test-audit-hash-secret-rotated-32ch"; // secrets-scan:allow test fixture AUDIT_HASH_SECRET

function payload(entityId: string, createdAt: Date): Omit<AuditHashPayload, "prevHash"> {
  return {
    organizationId: "org-1",
    userId: null,
    entityType: "invoice",
    entityId,
    action: "POST",
    oldValues: null,
    newValues: { n: entityId },
    changes: { source: "test" },
    clientIp: null,
    userAgent: null,
    createdAt,
  };
}

function row(
  id: string,
  createdAt: Date,
  prevHash: string | null,
  secret: string,
): AuditChainRecord {
  const body = payload(id, createdAt);
  return {
    id,
    createdAt,
    hash: computeAuditHash({ ...body, prevHash }, secret),
    payload: body,
  };
}

describe("audit chain epochs", () => {
  it("verifies a chain across a secret rotation and flags tamper", () => {
    const t0 = new Date("2026-01-01T00:00:00.000Z");
    const t1 = new Date("2026-06-01T00:00:00.000Z");
    const opened = new Date("2026-06-15T00:00:00.000Z");
    const t2 = new Date("2026-07-01T00:00:00.000Z");
    const first = row("a", t0, null, OLD);
    const second = row("b", t1, first.hash, OLD);
    const third = row("c", t2, second.hash, NEXT);
    const { secrets } = loadAuditHashRing({
      currentSecret: NEXT,
      currentId: "a2026",
      previousList: `legacy:${OLD}`,
    });
    const epochs = [
      {
        epoch: 1,
        keyId: "a2026",
        organizationId: "org-1",
        anchorHash: second.hash,
        startedAt: opened,
      },
    ];
    const ok = verifyAuditChainSegment({
      rows: [first, second, third],
      epochs,
      secrets,
      nullHash: "compromised",
    });
    assert.deepEqual(ok.compromisedIds, []);
    assert.deepEqual(ok.anchorMismatches, []);

    const tampered = {
      ...third,
      payload: { ...third.payload, newValues: { n: "changed" } },
    };
    const bad = verifyAuditChainSegment({
      rows: [first, second, tampered],
      epochs,
      secrets,
      nullHash: "compromised",
    });
    assert.deepEqual(bad.compromisedIds, ["c"]);
  });

  it("refuses to open an epoch without a new key id and the legacy secret", () => {
    assert.throws(
      () =>
        assertEpochOpenAllowed({
          currentKeyId: LEGACY_KEY_ID,
          ringKeyIds: [LEGACY_KEY_ID],
          latestEpochKeyId: null,
          hashedRowCount: 3,
        }),
      /new id/,
    );
    assert.throws(
      () =>
        assertEpochOpenAllowed({
          currentKeyId: "a2026",
          ringKeyIds: ["a2026"],
          latestEpochKeyId: null,
          hashedRowCount: 3,
        }),
      /legacy/,
    );
    const allowed = assertEpochOpenAllowed({
      currentKeyId: "a2026",
      ringKeyIds: ["a2026", LEGACY_KEY_ID],
      latestEpochKeyId: null,
      hashedRowCount: 3,
    });
    assert.equal(allowed.nextEpochHint, "new");
  });

  it("skips leading null hashes for orchestrator and still detects a later gap", () => {
    const t0 = new Date("2026-01-01T00:00:00.000Z");
    const t1 = new Date("2026-02-01T00:00:00.000Z");
    const hashed = row("h", t1, null, OLD);
    const { secrets } = loadAuditHashRing({ currentSecret: OLD, currentId: LEGACY_KEY_ID });
    const skipped = verifyAuditChainSegment({
      rows: [
        {
          id: "old",
          createdAt: t0,
          hash: null,
          payload: payload("old", t0),
        },
        hashed,
      ],
      epochs: [],
      secrets,
      nullHash: "skip-leading",
    });
    assert.equal(skipped.skippedLeadingNulls, 1);
    assert.deepEqual(skipped.compromisedIds, []);

    const gap = verifyAuditChainSegment({
      rows: [
        hashed,
        {
          id: "gap",
          createdAt: new Date("2026-03-01T00:00:00.000Z"),
          hash: null,
          payload: payload("gap", new Date("2026-03-01T00:00:00.000Z")),
        },
      ],
      epochs: [],
      secrets,
      nullHash: "skip-leading",
    });
    assert.deepEqual(gap.compromisedIds, ["gap"]);
  });
});
