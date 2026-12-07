import { createHash } from "node:crypto";
import {
  decryptWithRing,
  encryptWithRing,
  loadKeyRing,
  type KeyRing,
} from "@era/satellite-kit/security/pii-keyring";

function ring(): KeyRing {
  const raw = process.env.PII_ENCRYPTION_KEY?.trim();
  if (!raw && process.env.NODE_ENV === "production") {
    throw new Error("PII_ENCRYPTION_KEY is required in production");
  }
  if (raw) {
    return loadKeyRing({
      currentMaterial: raw,
      currentId: process.env.PII_ENCRYPTION_KEY_ID,
      previousList: process.env.PII_ENCRYPTION_KEY_PREVIOUS,
    });
  }
  const fallback = process.env.JWT_SECRET ?? "clinic-dev-fallback";
  return loadKeyRing({
    fallbackKey: createHash("sha256").update(`PII_ENCRYPTION_KEY:${fallback}`).digest(),
    currentId: process.env.PII_ENCRYPTION_KEY_ID,
    previousList: process.env.PII_ENCRYPTION_KEY_PREVIOUS,
  });
}

export function encryptText(value: string): string {
  return encryptWithRing(value, ring());
}

export function decryptText(cipherPayload: string): string | null {
  return decryptWithRing(cipherPayload, ring());
}
