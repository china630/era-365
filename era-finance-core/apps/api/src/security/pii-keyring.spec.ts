import { createCipheriv, randomBytes } from "node:crypto";
import { deriveKeyMaterial } from "@era/satellite-kit/security/pii-keyring";

describe("finance pii keyring wiring", () => {
  const previousEnc = process.env.PII_ENCRYPTION_KEY;
  const previousId = process.env.PII_ENCRYPTION_KEY_ID;
  const previousPrev = process.env.PII_ENCRYPTION_KEY_PREVIOUS;
  const previousBlind = process.env.PII_BLIND_INDEX_KEY;
  const previousBlindId = process.env.PII_BLIND_INDEX_KEY_ID;
  const previousBlindPrev = process.env.PII_BLIND_INDEX_KEY_PREVIOUS;

  beforeEach(() => {
    jest.resetModules();
    process.env.PII_ENCRYPTION_KEY = "test-pii-encryption-key-rotated-32b"; // secrets-scan:allow test fixture PII_ENCRYPTION_KEY
    process.env.PII_ENCRYPTION_KEY_ID = "k2026";
    process.env.PII_ENCRYPTION_KEY_PREVIOUS = "legacy:test-pii-encryption-key-32chars!!"; // secrets-scan:allow test fixture PII_ENCRYPTION_KEY
    process.env.PII_BLIND_INDEX_KEY = "test-pii-blind-index-key-rotated!!"; // secrets-scan:allow test fixture PII_BLIND_INDEX_KEY
    process.env.PII_BLIND_INDEX_KEY_ID = "b2";
    process.env.PII_BLIND_INDEX_KEY_PREVIOUS = "legacy:test-pii-blind-index-key-32chars!"; // secrets-scan:allow test fixture PII_BLIND_INDEX_KEY
  });

  afterAll(() => {
    restore("PII_ENCRYPTION_KEY", previousEnc);
    restore("PII_ENCRYPTION_KEY_ID", previousId);
    restore("PII_ENCRYPTION_KEY_PREVIOUS", previousPrev);
    restore("PII_BLIND_INDEX_KEY", previousBlind);
    restore("PII_BLIND_INDEX_KEY_ID", previousBlindId);
    restore("PII_BLIND_INDEX_KEY_PREVIOUS", previousBlindPrev);
  });

  it("decrypts legacy v1 and encrypts with the current key id", async () => {
    const { decryptText, encryptText } = await import("./pii-crypto.util");
    const key = deriveKeyMaterial("test-pii-encryption-key-32chars!!");
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const body = Buffer.concat([cipher.update("Ada", "utf8"), cipher.final()]);
    const legacy = ["v1", iv.toString("base64url"), body.toString("base64url"), cipher.getAuthTag().toString("base64url")].join(".");
    expect(decryptText(legacy)).toBe("Ada");
    const next = encryptText("Ada");
    expect(next.startsWith("v2:k2026:")).toBe(true);
    expect(decryptText(next)).toBe("Ada");
  });

  it("blind lookup includes the previous key", async () => {
    const { blindIndex, blindIndexCandidates } = await import("./pii-crypto.util");
    const current = blindIndex("voen", "1234567890");
    const all = blindIndexCandidates("voen", "1234567890");
    expect(all[0]).toBe(current);
    expect(all.length).toBeGreaterThan(1);
  });
});

function restore(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}
