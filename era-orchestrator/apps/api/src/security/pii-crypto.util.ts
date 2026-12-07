import { createHash } from "node:crypto";
import {
  blindIndexCandidatesWithRing,
  blindIndexWithRing,
  decryptWithRing,
  encryptWithRing,
  loadKeyRing,
  type KeyRing,
} from "@era/satellite-kit/security/pii-keyring";
import { finBlindLabel, voenBlindLabel } from "@era/satellite-kit/security/pii-labels";

function fallbackKey(primaryName: string, fallbackSecretName: string): Buffer {
  const fallback = process.env[fallbackSecretName] ?? "erafinance-dev-fallback";
  // eslint-disable-next-line no-console
  console.warn(
    `[pii-crypto] ${primaryName} missing; using non-prod fallback via ${fallbackSecretName}`,
  );
  return createHash("sha256").update(`${primaryName}:${fallback}`).digest();
}

function ringFor(primaryName: "PII_ENCRYPTION_KEY" | "PII_BLIND_INDEX_KEY"): KeyRing {
  const raw = process.env[primaryName]?.trim();
  const idName = primaryName === "PII_ENCRYPTION_KEY" ? "PII_ENCRYPTION_KEY_ID" : "PII_BLIND_INDEX_KEY_ID";
  const prevName =
    primaryName === "PII_ENCRYPTION_KEY" ? "PII_ENCRYPTION_KEY_PREVIOUS" : "PII_BLIND_INDEX_KEY_PREVIOUS";
  if (!raw && process.env.NODE_ENV === "production") {
    throw new Error(
      `${primaryName} is required in production; refusing JWT_SECRET / hardcoded fallback`,
    );
  }
  if (raw) {
    return loadKeyRing({
      currentMaterial: raw,
      currentId: process.env[idName],
      previousList: process.env[prevName],
    });
  }
  return loadKeyRing({
    fallbackKey: fallbackKey(primaryName, "JWT_SECRET"),
    currentId: process.env[idName],
    previousList: process.env[prevName],
  });
}

export function normalizeVoen(value: string): string {
  return value.replace(/\D/g, "");
}

export function normalizeFin(value: string): string {
  return value.trim().toUpperCase();
}

export function normalizeName(value: string): string {
  return value.trim();
}

function shortHash(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 24);
}

export function placeholderOrgTaxId(voen: string): string {
  return `__enc__org__${shortHash(normalizeVoen(voen))}`;
}

export function placeholderEmployeeFin(fin: string): string {
  return `__enc__fin__${shortHash(normalizeFin(fin))}`;
}

export function placeholderEmployeeFirstName(name: string): string {
  return `__enc__fn__${shortHash(normalizeName(name))}`;
}

export function placeholderEmployeeLastName(name: string): string {
  return `__enc__ln__${shortHash(normalizeName(name))}`;
}

export function placeholderCounterpartyTaxId(voen: string): string {
  return `__enc__cp__${shortHash(normalizeVoen(voen))}`;
}

export function placeholderCounterpartyName(name: string): string {
  return `__enc__name__${shortHash(normalizeName(name))}`;
}

export function blindIndex(kind: "voen" | "fin", value: string): string {
  const label = kind === "voen" ? voenBlindLabel(value) : finBlindLabel(value);
  return blindIndexWithRing(label, ringFor("PII_BLIND_INDEX_KEY"));
}

export function blindIndexCandidates(kind: "voen" | "fin", value: string): string[] {
  const label = kind === "voen" ? voenBlindLabel(value) : finBlindLabel(value);
  return blindIndexCandidatesWithRing(label, ringFor("PII_BLIND_INDEX_KEY"));
}

export function encryptText(value: string): string {
  return encryptWithRing(value, ringFor("PII_ENCRYPTION_KEY"));
}

export function decryptText(cipherPayload: string): string | null {
  return decryptWithRing(cipherPayload, ringFor("PII_ENCRYPTION_KEY"));
}

export function decodeOrganizationTaxId(
  org: { taxIdCipher?: string | null } | null | undefined,
): string {
  if (!org?.taxIdCipher) return "";
  return decryptText(org.taxIdCipher) ?? "";
}
