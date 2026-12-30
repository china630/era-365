/** Shared Redis key namespace for per-session staff logout (Finance + all satellites). */
export const STAFF_SESSION_REVOCATION_SID_KEY_PREFIX = "era:staff:sess-rev:";

/** Legacy tokens without `sid` / session `jti` — revoked by SHA-256 of the raw JWT string. */
export const STAFF_SESSION_REVOCATION_TOKEN_KEY_PREFIX = "era:staff:tok-rev:";

/** Upper bound for minimal Redis client operations (logout / refresh / access checks). */
export const STAFF_SESSION_REVOCATION_REDIS_TIMEOUT_MS = 200;

/** Set to `1` in tests to exercise Redis when `REDIS_URL` is set. */
export const STAFF_SESSION_REVOCATION_REDIS_TEST_ENV = "STAFF_SESSION_REVOCATION_REDIS";

/** Preferred env: same URL + DB on every Finance/satellite replica (falls back to `REDIS_URL`). */
export const STAFF_SESSION_REVOCATION_REDIS_URL_ENV = "STAFF_SESSION_REVOCATION_REDIS_URL";