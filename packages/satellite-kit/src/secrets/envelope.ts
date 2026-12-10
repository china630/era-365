import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { readFileSync } from "node:fs";

const VERSION = "v1";
const HKDF_SALT = Buffer.from("era-secrets-hkdf-v1", "utf8");
const HKDF_INFO = Buffer.from("era-managed-secret-v1", "utf8");

export class ManagedSecretCryptoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ManagedSecretCryptoError";
  }
}

/**
 * 32-byte AES key. Accepts 64 hex chars, standard base64 of 32 bytes,
 * or any other string of at least 32 bytes via HKDF-SHA256.
 * The salt is not secret. The master key is.
 */
export function masterKeyBytes(raw: string): Buffer {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new ManagedSecretCryptoError("ERA_SECRETS_MASTER_KEY is empty");
  }
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, "hex");
  }
  const b64 = Buffer.from(trimmed, "base64");
  if (b64.length === 32 && !trimmed.includes(".") && trimmed.length >= 43) {
    return b64;
  }
  if (Buffer.byteLength(trimmed, "utf8") < 32) {
    throw new ManagedSecretCryptoError("ERA_SECRETS_MASTER_KEY is too short");
  }
  return Buffer.from(hkdfSync("sha256", Buffer.from(trimmed, "utf8"), HKDF_SALT, HKDF_INFO, 32));
}

export function readMasterKeyMaterial(env: NodeJS.ProcessEnv = process.env): string {
  const file = env.ERA_SECRETS_MASTER_KEY_FILE?.trim();
  if (file) {
    return readFileSync(file, "utf8").trim();
  }
  return env.ERA_SECRETS_MASTER_KEY?.trim() ?? "";
}

export function loadMasterKey(env: NodeJS.ProcessEnv = process.env): Buffer {
  const raw = readMasterKeyMaterial(env);
  if (!raw) {
    throw new ManagedSecretCryptoError("ERA_SECRETS_MASTER_KEY is required");
  }
  return masterKeyBytes(raw);
}

/** `v1.<iv>.<ciphertext>.<tag>` base64url. AAD is the secret name. */
export function encryptManagedSecret(plaintext: string, name: string, key: Buffer): string {
  if (key.length !== 32) {
    throw new ManagedSecretCryptoError("managed-secret key must be 32 bytes");
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(name, "utf8"));
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString("base64url"), ct.toString("base64url"), tag.toString("base64url")].join(".");
}

export function decryptManagedSecret(payload: string, name: string, key: Buffer): string {
  const parts = payload.split(".");
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new ManagedSecretCryptoError(`ciphertext for ${name} is not an envelope`);
  }
  const iv = Buffer.from(parts[1], "base64url");
  const ct = Buffer.from(parts[2], "base64url");
  const tag = Buffer.from(parts[3], "base64url");
  if (iv.length !== 12 || tag.length !== 16) {
    throw new ManagedSecretCryptoError(`ciphertext for ${name} is not an envelope`);
  }
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(Buffer.from(name, "utf8"));
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(ct), decipher.final()]);
    return plain.toString("utf8");
  } catch {
    throw new ManagedSecretCryptoError(`ERA_SECRETS_MASTER_KEY cannot decrypt ${name}`);
  }
}

export function timingSafeSecretEqual(left: string, right: string): boolean {
  const a = Buffer.from(left, "utf8");
  const b = Buffer.from(right, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
