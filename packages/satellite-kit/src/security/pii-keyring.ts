import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";

/** Key id for ciphertext written before key ids existed (`v1.iv.ct.tag`). */
export const LEGACY_KEY_ID = "legacy";

const AES = "aes-256-gcm";
const KEY_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

export type KeyRingEntry = {
  id: string;
  key: Buffer;
};

export type KeyRing = {
  currentId: string;
  entries: KeyRingEntry[];
};

/** Same derivation the historical PII helpers used (base64 when it yields >= 32 bytes, else utf8). */
export function deriveKeyMaterial(raw: string): Buffer {
  const trimmed = raw.trim();
  const asB64 = Buffer.from(trimmed, "base64");
  if (asB64.length >= 32) return createHash("sha256").update(asB64).digest();
  return createHash("sha256").update(trimmed).digest();
}

export function parseKeyId(raw: string | undefined | null, fallback = LEGACY_KEY_ID): string {
  const id = raw?.trim() || fallback;
  if (!KEY_ID_RE.test(id)) {
    throw new Error(`Key id must match ${KEY_ID_RE.source}`);
  }
  return id;
}

/**
 * Comma-separated previous keys.
 * Each item is `id:material` (split on the first colon) or bare material, which is id `legacy`.
 */
export function parsePreviousKeyList(raw: string | undefined | null): Array<{ id: string; material: string }> {
  if (!raw?.trim()) return [];
  const out: Array<{ id: string; material: string }> = [];
  const seen = new Set<string>();
  for (const part of raw.split(",")) {
    const token = part.trim();
    if (!token) continue;
    const colon = token.indexOf(":");
    let id = LEGACY_KEY_ID;
    let material = token;
    if (colon > 0 && KEY_ID_RE.test(token.slice(0, colon))) {
      id = token.slice(0, colon);
      material = token.slice(colon + 1).trim();
    }
    if (!material) {
      throw new Error(`Previous key "${id}" has empty material`);
    }
    if (seen.has(id)) {
      throw new Error(`Duplicate previous key id "${id}"`);
    }
    seen.add(id);
    out.push({ id, material });
  }
  return out;
}

export function loadKeyRing(input: {
  currentMaterial?: string | null;
  currentId?: string | null;
  previousList?: string | null;
  /** Used when currentMaterial is unset (non-production fallback). */
  fallbackKey?: Buffer | null;
}): KeyRing {
  const currentId = parseKeyId(input.currentId, LEGACY_KEY_ID);
  const entries: KeyRingEntry[] = [];
  const seen = new Set<string>();

  const push = (id: string, key: Buffer) => {
    if (seen.has(id)) return;
    seen.add(id);
    entries.push({ id, key });
  };

  const currentRaw = input.currentMaterial?.trim();
  if (currentRaw) {
    push(currentId, deriveKeyMaterial(currentRaw));
  } else if (input.fallbackKey && input.fallbackKey.length === 32) {
    push(currentId, input.fallbackKey);
  } else {
    throw new Error("Current key material is required");
  }

  for (const prev of parsePreviousKeyList(input.previousList)) {
    if (prev.id === currentId) continue;
    push(prev.id, deriveKeyMaterial(prev.material));
  }

  return { currentId, entries };
}

export function keyById(ring: KeyRing, id: string): Buffer | undefined {
  return ring.entries.find((entry) => entry.id === id)?.key;
}

/** `v2:<kid>:<iv>:<ct>:<tag>`. Legacy `v1.<iv>.<ct>.<tag>` returns `legacy`. */
export function ciphertextKeyId(payload: string): string | null {
  if (payload.startsWith("v2:")) {
    const parts = payload.split(":");
    if (parts.length !== 5 || parts[0] !== "v2" || !KEY_ID_RE.test(parts[1] ?? "")) return null;
    if (!parts[2] || !parts[3] || !parts[4]) return null;
    return parts[1] ?? null;
  }
  const [version, iv, body, tag, extra] = payload.split(".");
  if (version === "v1" && iv && body && tag && extra === undefined) return LEGACY_KEY_ID;
  return null;
}

/**
 * Current ciphertext matches the active key id.
 * Id `legacy` (no rotation yet) stays on historical `v1.iv.ct.tag` so the previous
 * process can still decrypt. A deliberate non-legacy id writes `v2`.
 */
export function isCurrentCipher(payload: string, ring: KeyRing): boolean {
  if (ciphertextKeyId(payload) !== ring.currentId) return false;
  if (ring.currentId === LEGACY_KEY_ID) return payload.startsWith("v1.");
  return payload.startsWith("v2:");
}

export function encryptWithRing(plaintext: string, ring: KeyRing): string {
  const key = keyById(ring, ring.currentId);
  if (!key) throw new Error("Current key is missing from the ring");
  const iv = randomBytes(12);
  const cipher = createCipheriv(AES, key, iv);
  const body = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  const ivB64 = iv.toString("base64url");
  const bodyB64 = body.toString("base64url");
  const tagB64 = tag.toString("base64url");
  if (ring.currentId === LEGACY_KEY_ID) {
    return ["v1", ivB64, bodyB64, tagB64].join(".");
  }
  return ["v2", ring.currentId, ivB64, bodyB64, tagB64].join(":");
}

function openAes(key: Buffer, ivB64: string, bodyB64: string, tagB64: string): string | null {
  try {
    const iv = Buffer.from(ivB64, "base64url");
    const body = Buffer.from(bodyB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");
    const decipher = createDecipheriv(AES, key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/**
 * v2 decrypts with the named key. v1 (no key id) decrypts only with the `legacy` key.
 */
export function decryptWithRing(payload: string, ring: KeyRing): string | null {
  if (!payload) return null;
  if (payload.startsWith("v2:")) {
    const parts = payload.split(":");
    if (parts.length !== 5 || parts[0] !== "v2") return null;
    const kid = parts[1] ?? "";
    if (!KEY_ID_RE.test(kid)) return null;
    const key = keyById(ring, kid);
    if (!key || !parts[2] || !parts[3] || !parts[4]) return null;
    return openAes(key, parts[2], parts[3], parts[4]);
  }
  const [version, iv, body, tag, extra] = payload.split(".");
  if (version !== "v1" || !iv || !body || !tag || extra !== undefined) return null;
  const key = keyById(ring, LEGACY_KEY_ID);
  if (!key) return null;
  return openAes(key, iv, body, tag);
}

export function blindIndexWithRing(label: string, ring: KeyRing): string {
  const key = keyById(ring, ring.currentId);
  if (!key) throw new Error("Current key is missing from the ring");
  return createHmac("sha256", key).update(label).digest("hex");
}

/** Current HMAC first, then previous keys. Duplicates removed. */
export function blindIndexCandidatesWithRing(label: string, ring: KeyRing): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of ring.entries) {
    const mac = createHmac("sha256", entry.key).update(label).digest("hex");
    if (seen.has(mac)) continue;
    seen.add(mac);
    out.push(mac);
  }
  return out;
}
