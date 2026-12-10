/**
 * Platform secrets moved out of prod `.env` into the encrypted store.
 * PII and audit material stay opaque here. Key ids, previous keys, and
 * ciphertext re-encryption belong to the keyring (ADR pii-keyring-and-audit-epochs).
 */

export const MANAGED_SECRET_NAMES = [
  "ORCHESTRATOR_INTERNAL_SERVICE_TOKEN",
  "MDM_INTERNAL_SERVICE_TOKEN",
  "SATELLITE_BRIDGE_SECRET",
  "PII_ENCRYPTION_KEY",
  "PII_BLIND_INDEX_KEY",
  "AUDIT_HASH_SECRET",
  "PAYROLL_EXPORT_SIGN_SECRET",
  "BANK_DBO_OTP_PEPPER",
  "FINANCE_INTERNAL_SERVICE_TOKEN",
] as const;

export type ManagedSecretName = (typeof MANAGED_SECRET_NAMES)[number];

/** Manual rotation would fork ciphertext that the keyring still has to decrypt. */
export const KEYRING_ROTATION_NAMES = new Set<ManagedSecretName>([
  "PII_ENCRYPTION_KEY",
  "PII_BLIND_INDEX_KEY",
  "AUDIT_HASH_SECRET",
]);

/** Shared across processes. Verifiers accept the previous value during the window. */
export const ROTATION_WINDOW_MS = 15 * 60 * 1000;

export function isManagedSecretName(name: string): name is ManagedSecretName {
  return (MANAGED_SECRET_NAMES as readonly string[]).includes(name);
}
