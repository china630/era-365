import { createHash } from "node:crypto";
import {
  blindIndexCandidatesWithRing,
  blindIndexWithRing,
  loadKeyRing,
  type KeyRing,
} from "@era/satellite-kit/security/pii-keyring";
import { normalizeVoen, voenBlindLabel } from "@era/satellite-kit/security/pii-labels";

export { normalizeVoen };

function ring(keyEnv?: string): KeyRing {
  const raw = keyEnv?.trim() || process.env.PII_BLIND_INDEX_KEY?.trim();
  if (raw) {
    return loadKeyRing({
      currentMaterial: raw,
      currentId: process.env.PII_BLIND_INDEX_KEY_ID,
      previousList: process.env.PII_BLIND_INDEX_KEY_PREVIOUS,
    });
  }
  return loadKeyRing({
    fallbackKey: createHash("sha256")
      .update("PII_BLIND_INDEX_KEY:erafinance-dev-fallback")
      .digest(),
    currentId: process.env.PII_BLIND_INDEX_KEY_ID,
    previousList: process.env.PII_BLIND_INDEX_KEY_PREVIOUS,
  });
}

export function blindIndexForVoen(value: string, keyEnv?: string): string {
  return blindIndexWithRing(voenBlindLabel(value), ring(keyEnv));
}

export function blindIndexCandidatesForVoen(value: string, keyEnv?: string): string[] {
  return blindIndexCandidatesWithRing(voenBlindLabel(value), ring(keyEnv));
}
