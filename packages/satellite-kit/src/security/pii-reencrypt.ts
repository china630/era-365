import {
  blindIndexWithRing,
  ciphertextKeyId,
  decryptWithRing,
  encryptWithRing,
  isCurrentCipher,
  type KeyRing,
} from "./pii-keyring";

export type RowPlan = {
  updates: Record<string, string>;
  decryptFailed: string[];
  cipherRewritten: number;
  blindRewritten: number;
};

export type CipherColumn = {
  column: string;
};

export type BlindColumn = {
  column: string;
  /** Plaintext column used when ciphertext is absent (bank VÖEN). */
  plainColumn?: string;
  /** Cipher column whose plaintext feeds the HMAC. */
  fromCipher?: string;
  /** Return null to skip the blind index. */
  label: (plain: string, row: Record<string, unknown>) => string | null;
};

function asString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

/**
 * Plan an idempotent update: rewrite ciphertext that is not the current key's format
 * (`v1` while the id is `legacy`, otherwise `v2`),
 * and blind indexes that are not the current HMAC. Already-current fields are left untouched.
 */
export function planRowReencrypt(
  row: Record<string, unknown>,
  ciphers: CipherColumn[],
  blinds: BlindColumn[],
  encRing: KeyRing,
  blindRing: KeyRing,
): RowPlan {
  const updates: Record<string, string> = {};
  const decryptFailed: string[] = [];
  const plains = new Map<string, string>();
  let cipherRewritten = 0;

  for (const field of ciphers) {
    const current = asString(row[field.column]);
    if (!current) continue;
    if (isCurrentCipher(current, encRing)) {
      const plain = decryptWithRing(current, encRing);
      if (plain !== null) plains.set(field.column, plain);
      continue;
    }
    if (ciphertextKeyId(current) === null && !current.startsWith("v1.") && !current.startsWith("v2:")) {
      decryptFailed.push(field.column);
      continue;
    }
    const plain = decryptWithRing(current, encRing);
    if (plain === null) {
      decryptFailed.push(field.column);
      continue;
    }
    plains.set(field.column, plain);
    updates[field.column] = encryptWithRing(plain, encRing);
    cipherRewritten += 1;
  }

  for (const field of blinds) {
    if (!field.plainColumn || !field.fromCipher) continue;
    const plain = asString(row[field.plainColumn]);
    const cipher = asString(row[field.fromCipher]);
    if (!plain || cipher || updates[field.fromCipher]) continue;
    updates[field.fromCipher] = encryptWithRing(plain, encRing);
    plains.set(field.fromCipher, plain);
    cipherRewritten += 1;
  }

  let blindRewritten = 0;
  for (const field of blinds) {
    let plain: string | null = null;
    if (field.plainColumn) {
      plain = asString(row[field.plainColumn]);
    }
    if (!plain && field.fromCipher) {
      plain = plains.get(field.fromCipher) ?? null;
      if (!plain) {
        const cipher = asString(row[field.fromCipher]);
        if (cipher) plain = decryptWithRing(cipher, encRing);
      }
    }
    if (!plain) continue;
    const label = field.label(plain, row);
    if (!label) continue;
    const next = blindIndexWithRing(label, blindRing);
    const stored = asString(row[field.column]);
    if (stored === next) continue;
    updates[field.column] = next;
    blindRewritten += 1;
  }

  return { updates, decryptFailed, cipherRewritten, blindRewritten };
}
