import { createHash, randomUUID } from "crypto";
import { decodeJwt, type JWTPayload } from "jose";
import {
  STAFF_SESSION_REVOCATION_REDIS_TEST_ENV,
  STAFF_SESSION_REVOCATION_SID_KEY_PREFIX,
  STAFF_SESSION_REVOCATION_TOKEN_KEY_PREFIX,
} from "@era/contracts";
import { staffSessionRevocationLifetimeFloorMs } from "./staff-session-revocation-duration";
import { redisCommand, redisGet, redisSetEx, redisTtlSec } from "../redis/minimal-redis";

type MemoryEntry = { expiresAtMs: number };

const revokedSids = new Map<string, MemoryEntry>();
const revokedTokenHashes = new Map<string, MemoryEntry>();

const ACCESS_REDIS_COOLDOWN_MS = 4_000;

let redisWriteBroken = false;
let redisUnavailableForRefresh = false;
let redisDegradedLogged = false;
let accessRedisFailOpenUntil = 0;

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

function markRedisHealthy(): void {
  redisWriteBroken = false;
  redisUnavailableForRefresh = false;
  redisDegradedLogged = false;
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

/** Shared Redis key for `sid` claim or JWT `jti` (same session id namespace). */
export function staffSessionRevocationRedisKeyForSessionId(sessionId: string): string {
  return `${STAFF_SESSION_REVOCATION_SID_KEY_PREFIX}${sessionId.trim()}`;
}

export function staffSessionRevocationRedisKeyForTokenHash(hash: string): string {
  return `${STAFF_SESSION_REVOCATION_TOKEN_KEY_PREFIX}${hash.trim()}`;
}

export function staffSessionRevocationIdsFromDecoded(
  decoded: JWTPayload,
): string[] {
  const out = new Set<string>();
  const sid =
    typeof decoded.sid === "string" ? decoded.sid.trim() : "";
  const jti =
    typeof decoded.jti === "string" ? decoded.jti.trim() : "";
  if (sid) out.add(sid);
  if (jti) out.add(jti);
  return [...out];
}

export function staffSessionRevocationPrimaryIdFromDecoded(
  decoded: JWTPayload,
): string | undefined {
  const sid =
    typeof decoded.sid === "string" ? decoded.sid.trim() : "";
  if (sid) return sid;
  const jti =
    typeof decoded.jti === "string" ? decoded.jti.trim() : "";
  return jti || undefined;
}

function ttlSecFromExpiresAt(expiresAtMs: number): number {
  return Math.max(1, Math.ceil((expiresAtMs - Date.now()) / 1000));
}

function revocationExpiresAtMs(requestedMs: number): number {
  const floor = staffSessionRevocationLifetimeFloorMs();
  return Math.max(requestedMs, Date.now() + floor);
}

function rememberSidLocal(sid: string, expiresAtMs: number): void {
  purgeExpired(revokedSids);
  const prev = revokedSids.get(sid);
  const nextMs = Math.max(expiresAtMs, prev?.expiresAtMs ?? 0);
  revokedSids.set(sid, { expiresAtMs: nextMs });
}

function rememberTokenHashLocal(hash: string, expiresAtMs: number): void {
  purgeExpired(revokedTokenHashes);
  const prev = revokedTokenHashes.get(hash);
  const nextMs = Math.max(expiresAtMs, prev?.expiresAtMs ?? 0);
  revokedTokenHashes.set(hash, { expiresAtMs: nextMs });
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
  let ttlSec = ttlSecFromExpiresAt(expiresAtMs);
  const existingTtl = await redisTtlSec(url, key);
  if (existingTtl != null) ttlSec = Math.max(ttlSec, existingTtl);
  const ok = await redisSetEx(url, key, "1", ttlSec);
  if (!ok) {
    redisWriteBroken = true;
    redisUnavailableForRefresh = true;
    logRedisDegradedOnce("Redis SET failed; refresh will refuse until Redis recovers");
  } else {
    markRedisHealthy();
  }
  return ok;
}

async function redisIsRevoked(
  key: string,
  forRefresh: boolean,
): Promise<boolean | "unavailable"> {
  const url = resolveStaffSessionRevocationRedisUrl();
  if (!url) return false;
  if (!forRefresh && Date.now() < accessRedisFailOpenUntil) {
    return false;
  }
  const result = await redisGet(url, key);
  if (!result.ok) {
    if (forRefresh) {
      redisUnavailableForRefresh = true;
      logRedisDegradedOnce("Redis GET failed during refresh revocation check");
    } else {
      accessRedisFailOpenUntil = Date.now() + ACCESS_REDIS_COOLDOWN_MS;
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
  const exp = revocationExpiresAtMs(expiresAtMs);
  rememberSidLocal(id, exp);
  await redisMarkRevoked(staffSessionRevocationRedisKeyForSessionId(id), exp);
}

export async function revokeStaffSessionTokenHash(
  tokenHash: string,
  expiresAtMs: number,
): Promise<void> {
  const hash = tokenHash.trim();
  if (!hash) return;
  const exp = revocationExpiresAtMs(expiresAtMs);
  rememberTokenHashLocal(hash, exp);
  await redisMarkRevoked(staffSessionRevocationRedisKeyForTokenHash(hash), exp);
}

function tokenExpiresAtMs(decoded: JWTPayload, fallbackMs: number): number {
  const expSec = typeof decoded.exp === "number" ? decoded.exp : 0;
  return expSec > 0 ? expSec * 1000 : fallbackMs;
}

/** Revoke every distinct session id (`sid`/`jti`) plus legacy fingerprints when absent. */
export async function revokeStaffSessionTokens(input: {
  accessToken?: string | null;
  refreshToken?: string | null;
}): Promise<void> {
  const tokens = [input.accessToken, input.refreshToken].filter(
    (t): t is string => Boolean(t?.trim()),
  );
  const sidSet = new Set<string>();
  let maxExpMs = Date.now() + 8 * 60 * 60 * 1000;
  const legacyFingerprints = new Set<string>();

  for (const raw of tokens) {
    const trimmed = raw.trim();
    try {
      const decoded = decodeJwt(trimmed);
      maxExpMs = Math.max(maxExpMs, tokenExpiresAtMs(decoded, maxExpMs));
      const ids = staffSessionRevocationIdsFromDecoded(decoded);
      if (ids.length) {
        for (const id of ids) sidSet.add(id);
      } else {
        legacyFingerprints.add(staffSessionTokenFingerprint(trimmed));
      }
    } catch {
      legacyFingerprints.add(staffSessionTokenFingerprint(trimmed));
    }
  }

  const revokeExp = revocationExpiresAtMs(maxExpMs);
  for (const sid of sidSet) {
    await revokeStaffSessionSid(sid, revokeExp);
  }
  for (const hash of legacyFingerprints) {
    await revokeStaffSessionTokenHash(hash, revokeExp);
  }
}

export async function isStaffSessionSidRevoked(
  sid: string | undefined | null,
  options?: { forRefresh?: boolean },
): Promise<boolean> {
  const id = sid?.trim();
  if (!id) return false;
  if (isSidRevokedLocal(id)) return true;
  const redisState = await redisIsRevoked(
    staffSessionRevocationRedisKeyForSessionId(id),
    Boolean(options?.forRefresh),
  );
  if (redisState === "unavailable") {
    if (options?.forRefresh) {
      throw new StaffSessionRevocationRedisUnavailableError();
    }
    return false;
  }
  return redisState;
}

async function isStaffSessionTokenHashRevoked(
  hash: string,
  options?: { forRefresh?: boolean },
): Promise<boolean> {
  if (isTokenHashRevokedLocal(hash)) return true;
  const redisState = await redisIsRevoked(
    staffSessionRevocationRedisKeyForTokenHash(hash),
    Boolean(options?.forRefresh),
  );
  if (redisState === "unavailable") {
    if (options?.forRefresh) {
      throw new StaffSessionRevocationRedisUnavailableError();
    }
    return false;
  }
  return redisState;
}

/** Check revocation: session id when present in JWT, otherwise legacy token fingerprint only. */
export async function isStaffBearerTokenRevoked(
  rawToken: string,
  options?: { forRefresh?: boolean },
): Promise<boolean> {
  const token = rawToken.trim();
  if (!token) return false;
  try {
    const decoded = decodeJwt(token);
    const primary = staffSessionRevocationPrimaryIdFromDecoded(decoded);
    if (primary) {
      return isStaffSessionSidRevoked(primary, options);
    }
  } catch {
    /* legacy opaque token */
  }
  return isStaffSessionTokenHashRevoked(
    staffSessionTokenFingerprint(token),
    options,
  );
}

/** @deprecated Use isStaffBearerTokenRevoked — kept for callers migrating gradually. */
export async function isStaffSessionRawTokenRevoked(
  rawToken: string,
  options?: { forRefresh?: boolean },
): Promise<boolean> {
  return isStaffBearerTokenRevoked(rawToken, options);
}

/** Ping + write probe before refresh when a shared store URL is configured. */
export async function ensureStaffSessionRevocationRedisReadyForRefresh(): Promise<void> {
  const url = resolveStaffSessionRevocationRedisUrl();
  if (!url) return;
  const probe = await redisCommand(url, ["PING"]);
  if (!probe.ok || probe.value !== "PONG") {
    redisUnavailableForRefresh = true;
    logRedisDegradedOnce("Redis PING failed; refusing staff refresh");
    throw new StaffSessionRevocationRedisUnavailableError();
  }
  const probeKey = `era:staff:revoc-write-probe:${randomUUID()}`;
  const wrote = await redisSetEx(url, probeKey, "1", 5);
  if (!wrote) {
    redisWriteBroken = true;
    redisUnavailableForRefresh = true;
    logRedisDegradedOnce("Redis write probe failed; refusing staff refresh");
    throw new StaffSessionRevocationRedisUnavailableError();
  }
  markRedisHealthy();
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
  accessRedisFailOpenUntil = 0;
}