import type { ConfigService } from "@nestjs/config";

/** True for empty values and any `CHANGE_ME…` / `change-me…` placeholder (`_` ≡ `-`, case-insensitive). */
export function isPlaceholderJwtSecret(value: string | undefined | null): boolean {
  const folded = (value ?? "").trim().toLowerCase().replace(/_/g, "-");
  return !folded || folded.startsWith("change-me");
}

/**
 * Resolve a JWT signing secret.
 * - production: fail-closed (missing or placeholder → throw at module start).
 * - otherwise: configured value, or the given local-only dev fallback.
 */
export function resolveJwtSecret(
  config: Pick<ConfigService, "get">,
  devFallback: string,
  key = "ERA_JWT_SECRET",
): string {
  const configured = config.get<string>(key)?.trim();
  const nodeEnv = (config.get<string>("NODE_ENV") ?? process.env.NODE_ENV ?? "")
    .trim()
    .toLowerCase();
  if (nodeEnv === "production") {
    if (!configured || isPlaceholderJwtSecret(configured)) {
      throw new Error(`${key} is required in production and must not be a placeholder`);
    }
    return configured;
  }
  return configured || devFallback;
}
