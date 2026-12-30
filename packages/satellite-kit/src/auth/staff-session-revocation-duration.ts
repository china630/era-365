/** Parses `7d`, `12h`, `30m`, `90s` duration strings to milliseconds. */
export function parseStaffSessionDurationMs(
  raw: string | undefined,
  fallbackMs: number,
): number {
  const value = raw?.trim();
  if (!value) return fallbackMs;
  const match = value.match(/^(\d+)\s*([smhd])$/i);
  if (!match) return fallbackMs;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return fallbackMs;
  const unit = match[2]!.toLowerCase();
  const mult =
    unit === "s" ? 1_000 : unit === "m" ? 60_000 : unit === "h" ? 3_600_000 : 86_400_000;
  return amount * mult;
}

const DEFAULT_REFRESH_FLOOR_MS = 7 * 24 * 60 * 60 * 1000;

/** Longest configured refresh lifetime — revocation TTL is never shorter than this. */
export function staffSessionRevocationLifetimeFloorMs(
  env: NodeJS.ProcessEnv = process.env,
): number {
  const explicit = env.STAFF_SESSION_REVOCATION_MAX_TTL?.trim();
  if (explicit) {
    return parseStaffSessionDurationMs(explicit, DEFAULT_REFRESH_FLOOR_MS);
  }
  const candidates = [
    env.JWT_REFRESH_EXPIRES,
    env.EXT_REFRESH_EXPIRES,
    "7d",
  ].map((v) => parseStaffSessionDurationMs(v, 0));
  return Math.max(DEFAULT_REFRESH_FLOOR_MS, ...candidates);
}