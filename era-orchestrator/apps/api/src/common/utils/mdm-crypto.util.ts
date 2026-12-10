import { createHash } from "node:crypto";
import {
  blindIndexCandidatesWithRing,
  blindIndexWithRing,
  encryptWithRing,
  loadKeyRing,
  type KeyRing,
} from "@era/satellite-kit/security/pii-keyring";
import {
  finBlindLabel,
  identifierBlindLabel,
  normalizeCountryCode,
  normalizeIdentifierValue,
  phoneBlindLabel,
  phoneBlindLabels,
  voenBlindLabel,
  type PersonIdentifierTypeKey,
} from "@era/satellite-kit/security/pii-labels";
import { getSecret } from "@era/satellite-kit/secrets";

export type { PersonIdentifierTypeKey };
export { normalizeCountryCode, normalizeIdentifierValue };

function ringFor(primaryName: "PII_ENCRYPTION_KEY" | "PII_BLIND_INDEX_KEY"): KeyRing {
  const raw = getSecret(primaryName).trim();
  const idName = primaryName === "PII_ENCRYPTION_KEY" ? "PII_ENCRYPTION_KEY_ID" : "PII_BLIND_INDEX_KEY_ID";
  const prevName =
    primaryName === "PII_ENCRYPTION_KEY" ? "PII_ENCRYPTION_KEY_PREVIOUS" : "PII_BLIND_INDEX_KEY_PREVIOUS";
  if (raw) {
    return loadKeyRing({
      currentMaterial: raw,
      currentId: process.env[idName],
      previousList: process.env[prevName],
    });
  }
  return loadKeyRing({
    fallbackKey: createHash("sha256").update(`${primaryName}:erafinance-dev-fallback`).digest(),
    currentId: process.env[idName],
    previousList: process.env[prevName],
  });
}

export function encryptText(value: string): string {
  return encryptWithRing(value, ringFor("PII_ENCRYPTION_KEY"));
}

export function blindIndexFin(fin: string): string {
  return blindIndexWithRing(finBlindLabel(fin), ringFor("PII_BLIND_INDEX_KEY"));
}

export function blindIndexFinCandidates(fin: string): string[] {
  return blindIndexCandidatesWithRing(finBlindLabel(fin), ringFor("PII_BLIND_INDEX_KEY"));
}

export function blindIndexVoen(voen: string): string {
  return blindIndexWithRing(voenBlindLabel(voen), ringFor("PII_BLIND_INDEX_KEY"));
}

export function blindIndexPhone(raw: string, nationalityIso?: string | null): string {
  return blindIndexWithRing(phoneBlindLabel(raw, nationalityIso), ringFor("PII_BLIND_INDEX_KEY"));
}

export function blindIndexPhoneCandidates(raw: string, nationalityIso?: string | null): string[] {
  const ring = ringFor("PII_BLIND_INDEX_KEY");
  const seen = new Set<string>();
  const out: string[] = [];
  for (const label of phoneBlindLabels(raw, nationalityIso)) {
    for (const mac of blindIndexCandidatesWithRing(label, ring)) {
      if (seen.has(mac)) continue;
      seen.add(mac);
      out.push(mac);
    }
  }
  return out;
}

export function blindIndexIdentifier(
  type: PersonIdentifierTypeKey,
  issuingCountry: string,
  value: string,
): string {
  return blindIndexWithRing(
    identifierBlindLabel(type, issuingCountry, value),
    ringFor("PII_BLIND_INDEX_KEY"),
  );
}

export function blindIndexIdentifierCandidates(
  type: PersonIdentifierTypeKey,
  issuingCountry: string,
  value: string,
): string[] {
  return blindIndexCandidatesWithRing(
    identifierBlindLabel(type, issuingCountry, value),
    ringFor("PII_BLIND_INDEX_KEY"),
  );
}
