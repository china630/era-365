import { createHash } from "crypto";
import { decodeJwt } from "jose";
import {
  STAFF_SESSION_REVOCATION_REDIS_TEST_ENV,
  STAFF_SESSION_REVOCATION_SID_KEY_PREFIX,
  STAFF_SESSION_REVOCATION_TOKEN_KEY_PREFIX,
} from "@era/contracts";
import { redisCommand, redisGet, redisSetEx } from "../redis/minimal-redis";

type MemoryEntry = { expiresAtMs: number };

const revokedSids = new Map<string, MemoryEntry>();
const revokedTokenHashes = new Map<string, MemoryEntry>();

let redisWriteBroken = false;
let redisUnavailableForRefresh = false;
let redisDegradedLogged = false;

function purgeExpired(map: Map<string, MemoryEntry>, now = Date.now()): void {
  for (const [key, entry] of map) {
    if (entry.expiresAtMs <= now) map.delete(key);
  }
}

function logRedisDegradedOnce(message: string): void {
  if (redisDegradedLogged) return;
  redisDegradedLogged = true;
  console.error(`[staff-session-revocation] ${message}`);
}

export function resolveStaffSessionRevocationRedisUrl(
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const url =
    env.STAFF_SESSION_REVOCATION_REDIS_URL?.trim() || env.REDIS_URL?.trim();
  if (!url) return null;
  if (env.NODE_ENV === "test" && env[STAFF_SESSION_REVOCATION_REDIS_TEST_ENV] !== "1") {
    return null;
  }
  return url;
}

export function staffSessionTokenFingerprint(rawToken: string): string {
  return createHash("sha256").update(rawToken.trim()).digest("hex");
}

function ttlSecFromExpiresAt(expiresAtMs: number): number {
  return Math.max(1, Math.ceil((expiresAtMs - Date.now()) / 1000));
}

function sidRedisKey(sid: string): string {
  return `${STAFF_SESSION_REVOCATION_SID_KEY_PREFIX}${sid}`;
}

function tokenRedisKey(hash: string): string {
  return `${STAFF_SESSION_REVOCATION_TOKEN_KEY_PREFIX}${hash}`;
}

function rememberSidLocal(sid: string, expiresAtMs: number): void {
  purgeExpired(revokedSids);
  revokedSids.set(sid, { expiresAtMs });
}

function rememberTokenHashLocal(hash: string, expiresAtMs: number): void {
  purgeExpired(revokedTokenHashes);
  revokedTokenHashes.set(hash, { expiresAtMs });
}

function isSidRevokedLocal(sid: string): boolean {
  purgeExpired(revokedSids);
  const entry = revokedSids.get(sid);
  if (!entry) return false;
  if (entry.expiresAtMs <= Date.now()) {
    revokedSids.delete(sid);
    return false;
  }
  return true;
}

function isTokenHashRevokedLocal(hash: string): boolean {
  purgeExpired(revokedTokenHashes);
  const entry = revokedTokenHashes.get(hash);
  if (!entry) return false;
  if (entry.expiresAtMs <= Date.now()) {
    revokedTokenHashes.delete(hash);
    return false;
  }
  return true;
}

async function redisMarkRevoked(key: string, expiresAtMs: number): Promise<boolean> {
  const url = resolveStaffSessionRevocationRedisUrl();
  if (!url) return true;
  const ok = await redisSetEx(url, key, "1", ttlSecFromExpiresAt(expiresAtMs));
  if (!ok) {
    redisWriteBroken = true;
    redisUnavailableForRefresh = true;
    logRedisDegradedOnce("Redis SET failed; refresh will refuse until Redis recovers");
  }
  return ok;
}

async function redisIsRevoked(key: string, forRefresh: boolean): Promise<boolean | "unavailable"> {
  const url = resolveStaffSessionRevocationRedisUrl();
  if (!url) return false;
  const result = await redisGet(url, key);
  if (!result.ok) {
    if (forRefresh) {
      redisUnavailableForRefresh = true;
      logRedisDegradedOnce("Redis GET failed during refresh revocation check");
    }
    return "unavailable";
  }
  if (result.value === null) return false;
  return result.value === "1";
}

export class StaffSessionRevocationRedisUnavailableError extends Error {
  constructor() {
    super("Staff session revocation store unavailable");
    this.name = "StaffSessionRevocationRedisUnavailableError";
  }
}

/** True when refresh must return 503 (Redis configured but unreachable). */
export function isStaffSessionRevocationRedisUnavailableForRefresh(): boolean {
  if (!resolveStaffSessionRevocationRedisUrl()) return false;
  return redisWriteBroken || redisUnavailableForRefresh;
}

export async function revokeStaffSessionSid(
  sid: string,
  expiresAtMs: number,
): Promise<void> {
  const id = sid.trim();
  if (!id) return;
  rememberSidLocal(id, expiresAtMs);
  await redisMarkRevoked(sidRedisKey(id), expiresAtMs);
}

export async function revokeStaffSessionTokenHash(
  tokenHash: string,
  expiresAtMs: number,
): Promise<void> {
  const hash = tokenHash.trim();
  if (!hash) return;
  rememberTokenHashLocal(hash, expiresAtMs);
  await redisMarkRevoked(tokenRedisKey(hash), expiresAtMs);
}

/** Revoke current session: stable `sid` when present, else raw JWT fingerprints (legacy). */
export async function revokeStaffSessionTokens(input: {
  accessToken?: string | null;
  refreshToken?: string | null;
}): Promise<void> {
  const tokens = [input.accessToken, input.refreshToken].filter(
    (t): t is string => Boolean(t?.trim()),
  );
  let sessionSid: string | undefined;
  let maxExpMs = Date.now() + 8 * 60 * 60 * 1000;
  for (const raw of tokens) {
    try {
      const decoded = decodeJwt(raw.trim());
      const sid =
        (typeof decoded.sid === "string" && decoded.sid.trim()) ||
        (typeof decoded.jti === "string" && decoded.jti.trim()) ||
        undefined;
      if (sid && !sessionSid) sessionSid = sid;
      const expSec = typeof decoded.exp === "number" ? decoded.exp : 0;
      if (expSec > 0) maxExpMs = Math.max(maxExpMs, expSec * 1000);
    } catch {
      /* ignore */
    }
  }
  if (sessionSid) {
    await revokeStaffSessionSid(sessionSid, maxExpMs);
    return;
  }
  for (const raw of tokens) {
    const hash = staffSessionTokenFingerprint(raw);
    await revokeStaffSessionTokenHash(hash, maxExpMs);
  }
}

export async function isStaffSessionSidRevoked(
  sid: string | undefined | null,
  options?: { forRefresh?: boolean },
): Promise<boolean> {
  const id = sid?.trim();
  if (!id) return false;
  if (isSidRevokedLocal(id)) return true;
  const redisState = await redisIsRevoked(sidRedisKey(id), Boolean(options?.forRefresh));
  if (redisState === "unavailable") {
    if (options?.forRefresh) {
      throw new StaffSessionRevocationRedisUnavailableError();
    }
    return false;
  }
  return redisState;
}

export async function isStaffSessionRawTokenRevoked(
  rawToken: string,
  options?: { forRefresh?: boolean },
): Promise<boolean> {
  const token = rawToken.trim();
  if (!token) return false;
  try {
    const decoded = decodeJwt(token);
    const sid =
      (typeof decoded.sid === "string" && decoded.sid.trim()) ||
      (typeof decoded.jti === "string" && decoded.jti.trim()) ||
      undefined;
    if (sid && (await isStaffSessionSidRevoked(sid, options))) return true;
  } catch {
    /* legacy parse fail → hash path */
  }
  const hash = staffSessionTokenFingerprint(token);
  if (isTokenHashRevokedLocal(hash)) return true;
  const redisState = await redisIsRevoked(tokenRedisKey(hash), Boolean(options?.forRefresh));
  if (redisState === "unavailable") {
    if (options?.forRefresh) {
      throw new StaffSessionRevocationRedisUnavailableError();
    }
    return false;
  }
  return redisState;
}

/** Ping Redis before refresh when a shared store URL is configured. */
export async function ensureStaffSessionRevocationRedisReadyForRefresh(): Promise<void> {
  const url = resolveStaffSessionRevocationRedisUrl();
  if (!url) return;
  const probe = await redisCommand(url, ["PING"]);
  if (!probe.ok || probe.value !== "PONG") {
    redisUnavailableForRefresh = true;
    logRedisDegradedOnce("Redis PING failed; refusing staff refresh");
    throw new StaffSessionRevocationRedisUnavailableError();
  }
  redisUnavailableForRefresh = false;
}

/** Sync guard after a prior Redis failure in this process (refresh only). */
export function assertStaffSessionRevocationRedisForRefresh(): void {
  if (isStaffSessionRevocationRedisUnavailableForRefresh()) {
    throw new StaffSessionRevocationRedisUnavailableError();
  }
}

/** Test helper */
export function clearStaffSessionRevocationsForTests(): void {
  revokedSids.clear();
  revokedTokenHashes.clear();
  redisWriteBroken = false;
  redisUnavailableForRefresh = false;
  redisDegradedLogged = false;
}