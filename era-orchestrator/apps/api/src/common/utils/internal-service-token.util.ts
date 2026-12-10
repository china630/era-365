import { UnauthorizedException } from "@nestjs/common";
import { acceptedSecretValues, secretMatches } from "@era/satellite-kit/secrets";

const MANAGED_TOKEN_KEYS = new Set([
  "ORCHESTRATOR_INTERNAL_SERVICE_TOKEN",
  "MDM_INTERNAL_SERVICE_TOKEN",
  "SATELLITE_BRIDGE_SECRET",
  "FINANCE_INTERNAL_SERVICE_TOKEN",
]);

function keyIsConfigured(name: string): boolean {
  if (MANAGED_TOKEN_KEYS.has(name)) return acceptedSecretValues(name).length > 0;
  return Boolean(process.env[name]?.trim());
}

function presentedMatchesKey(name: string, presented: string): boolean {
  if (MANAGED_TOKEN_KEYS.has(name)) return secretMatches(name, presented);
  const expected = process.env[name]?.trim() ?? "";
  return Boolean(expected) && expected === presented;
}

export function extractServiceToken(
  authorization?: string,
  xServiceToken?: string,
): string | undefined {
  if (xServiceToken?.trim()) return xServiceToken.trim();
  if (authorization?.startsWith("Bearer ")) {
    return authorization.slice(7).trim();
  }
  return authorization?.trim();
}

/** Env keys satellites and finance may present as Bearer to CP internal routes. */
export const CONTROL_PLANE_SERVICE_TOKEN_ENV_KEYS = [
  "ORCHESTRATOR_INTERNAL_SERVICE_TOKEN",
  "CONTROL_PLANE_SERVICE_TOKEN",
  "SATELLITE_EVENT_SERVICE_TOKEN",
] as const;

/**
 * Accept any configured control-plane / satellite event token.
 * Snapshot is called by industry satellites with SATELLITE_EVENT_SERVICE_TOKEN
 * and by Finance with CONTROL_PLANE_SERVICE_TOKEN — those secrets differ in prod.
 */
export function assertMatchingServiceToken(
  authorization: string | undefined,
  xServiceToken?: string,
  envKeys: readonly string[] = CONTROL_PLANE_SERVICE_TOKEN_ENV_KEYS,
): void {
  const presented = extractServiceToken(authorization, xServiceToken);
  const configured = envKeys.some((key) => keyIsConfigured(key));
  if (!configured) {
    if (process.env.NODE_ENV === "production") {
      throw new UnauthorizedException("Internal service token not configured");
    }
    return;
  }
  if (!presented || !envKeys.some((key) => presentedMatchesKey(key, presented))) {
    throw new UnauthorizedException("Invalid internal service token");
  }
}

export function assertInternalServiceToken(
  authorization: string | undefined,
  envKey = "ORCHESTRATOR_INTERNAL_SERVICE_TOKEN",
  xServiceToken?: string,
): void {
  // Named env first. CONTROL_PLANE_SERVICE_TOKEN is the same control-plane
  // identity Finance uses for SSO org provision — accept it when the named
  // key is unset so prod .env that only sets CONTROL_PLANE_SERVICE_TOKEN works.
  const token = extractServiceToken(authorization, xServiceToken);
  if (keyIsConfigured(envKey)) {
    if (!token || !presentedMatchesKey(envKey, token)) {
      throw new UnauthorizedException("Invalid internal service token");
    }
    return;
  }
  // Named secret missing. CONTROL_PLANE_SERVICE_TOKEN is the same control-plane
  // identity Finance uses for SSO org provision — accept it so a prod .env that
  // only sets CONTROL_PLANE_SERVICE_TOKEN still works. Dev may also use the event token.
  let expected = process.env.CONTROL_PLANE_SERVICE_TOKEN?.trim() ?? "";
  if (!expected && process.env.NODE_ENV !== "production") {
    expected = process.env.SATELLITE_EVENT_SERVICE_TOKEN?.trim() ?? "";
  }
  if (!expected) {
    if (process.env.NODE_ENV === "production") {
      throw new UnauthorizedException("Internal service token not configured");
    }
    return;
  }
  if (!token || token !== expected) {
    throw new UnauthorizedException("Invalid internal service token");
  }
}

export function maskPhone(phone: string | null | undefined): string | null {
  if (!phone?.trim()) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return "***";
  return `***${digits.slice(-2)}`;
}

export function maskEmail(email: string | null | undefined): string | null {
  if (!email?.trim()) return null;
  const trimmed = email.trim();
  const at = trimmed.lastIndexOf("@");
  if (at <= 0) return "***";
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at);
  const keep = local.slice(0, 1);
  return `${keep}***${domain}`;
}
