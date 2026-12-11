import assert from "node:assert/strict";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { describe, it } from "node:test";
import {
  LEGACY_KEY_ID,
  blindIndexCandidatesWithRing,
  blindIndexWithRing,
  decryptWithRing,
  deriveKeyMaterial,
  encryptWithRing,
  isCurrentCipher,
  loadKeyRing,
} from "./pii-keyring";
import { finBlindLabel, phoneBlindLabel, voenBlindLabel } from "./pii-labels";
import { planRowReencrypt } from "./pii-reencrypt";

const OLD = "test-pii-encryption-key-32chars!!";
const NEXT = "test-pii-encryption-key-rotated-32b"; // secrets-scan:allow test fixture PII_ENCRYPTION_KEY
const OLD_BLIND = "test-pii-blind-index-key-32chars!";
const NEXT_BLIND = "test-pii-blind-index-key-rotated!!";

/** Copy of the pre-keyring orchestrator/finance decrypt: dot v1 only, one key, no key id. */
function oldMasterDecryptV1(payload: string, material: string): string | null {
  const [version, ivB64, bodyB64, tagB64, extra] = payload.split(".");
  if (version !== "v1" || !ivB64 || !bodyB64 || !tagB64 || extra !== undefined) return null;
  try {
    const key = deriveKeyMaterial(material);
    const iv = Buffer.from(ivB64, "base64url");
    const body = Buffer.from(bodyB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

function legacyV1(plain: string, material: string): string {
  const key = deriveKeyMaterial(material);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv.toString("base64url"), body.toString("base64url"), tag.toString("base64url")].join(".");
}

describe("pii keyring", () => {
  it("decrypts legacy v1 with the legacy key and encrypts v2 with the current id", () => {
    const ring = loadKeyRing({
      currentMaterial: NEXT,
      currentId: "k2026",
      previousList: `legacy:${OLD}`,
    });
    const v1 = legacyV1("Ada", OLD);
    assert.equal(decryptWithRing(v1, ring), "Ada");
    const v2 = encryptWithRing("Ada", ring);
    assert.equal(v2.startsWith("v2:k2026:"), true);
    assert.equal(decryptWithRing(v2, ring), "Ada");
    assert.equal(isCurrentCipher(v2, ring), true);
    assert.equal(isCurrentCipher(v1, ring), false);
    assert.equal(decryptWithRing(v1, loadKeyRing({ currentMaterial: NEXT, currentId: "k2026" })), null);
  });

  it("writes v1 while the active id is legacy and still reads v2", () => {
    const ring = loadKeyRing({ currentMaterial: OLD });
    assert.equal(ring.currentId, LEGACY_KEY_ID);
    const written = encryptWithRing("Baku", ring);
    assert.equal(written.startsWith("v1."), true);
    assert.equal(isCurrentCipher(written, ring), true);
    assert.equal(oldMasterDecryptV1(written, OLD), "Baku");
    assert.equal(decryptWithRing(written, ring), "Baku");

    const rotated = loadKeyRing({
      currentMaterial: NEXT,
      currentId: "k2026",
      previousList: `legacy:${OLD}`,
    });
    const v2 = encryptWithRing("Baku", rotated);
    assert.equal(v2.startsWith("v2:k2026:"), true);
    assert.equal(decryptWithRing(v2, rotated), "Baku");
    assert.equal(oldMasterDecryptV1(v2, NEXT), null);
    assert.equal(decryptWithRing(legacyV1("Baku", OLD), ring), "Baku");
  });

  it("derives the same key as the historical helper", () => {
    const raw = "not-base64-key-material";
    assert.equal(
      deriveKeyMaterial(raw).equals(createHash("sha256").update(raw).digest()),
      true,
    );
  });

  it("blind index lookup includes the previous key until reindex", () => {
    const ring = loadKeyRing({
      currentMaterial: NEXT_BLIND,
      currentId: "b2",
      previousList: `legacy:${OLD_BLIND}`,
    });
    const label = finBlindLabel("5abcde1");
    const current = blindIndexWithRing(label, ring);
    const oldRing = loadKeyRing({ currentMaterial: OLD_BLIND });
    const previous = blindIndexWithRing(label, oldRing);
    const candidates = blindIndexCandidatesWithRing(label, ring);
    assert.equal(candidates[0], current);
    assert.equal(candidates.includes(previous), true);
    assert.notEqual(current, previous);
    assert.equal(voenBlindLabel("3700543341"), "voen:3700543341");
    assert.equal(phoneBlindLabel("+994501112233", "AZ").startsWith("phone:"), true);
  });

  it("re-encrypt is idempotent once the row uses the current key", () => {
    const enc = loadKeyRing({
      currentMaterial: NEXT,
      currentId: "k2026",
      previousList: `legacy:${OLD}`,
    });
    const blind = loadKeyRing({
      currentMaterial: NEXT_BLIND,
      currentId: "b2",
      previousList: `legacy:${OLD_BLIND}`,
    });
    const oldBlind = loadKeyRing({ currentMaterial: OLD_BLIND });
    const fin = "ABC1234";
    const row = {
      fin_cipher: legacyV1(fin, OLD),
      fin_blind_index: blindIndexWithRing(finBlindLabel(fin), oldBlind),
    };
    const first = planRowReencrypt(
      row,
      [{ column: "fin_cipher" }],
      [{ column: "fin_blind_index", fromCipher: "fin_cipher", label: (plain) => finBlindLabel(plain) }],
      enc,
      blind,
    );
    assert.equal(first.cipherRewritten, 1);
    assert.equal(first.blindRewritten, 1);
    assert.equal(decryptWithRing(first.updates.fin_cipher, enc), fin);
    const again = planRowReencrypt(
      { ...row, ...first.updates },
      [{ column: "fin_cipher" }],
      [{ column: "fin_blind_index", fromCipher: "fin_cipher", label: (plain) => finBlindLabel(plain) }],
      enc,
      blind,
    );
    assert.deepEqual(again.updates, {});
    assert.equal(again.decryptFailed.length, 0);
  });
});
