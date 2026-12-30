import { UnauthorizedException } from "@nestjs/common";
import {
  acceptedSecretValues,
  getSecret,
  isManagedSecretName,
  secretMatches,
} from "@era/satellite-kit/secrets";

function configuredValues(name: string): string[] {
  if (isManagedSecretName(name)) return acceptedSecretValues(name);
  const raw = process.env[name]?.trim() ?? "";
  return raw ? [raw] : [];
}

function keyIsConfigured(name: string): boolean {
  return configuredValues(name).length > 0;
}

function presentedMatchesKey(name: string, presented: string): boolean {
  if (isManagedSecretName(name)) return secretMatches(name, presented);
  return configuredValues(name).includes(presented);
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

export function anyServiceTokenKeyConfigured(
  envKeys: readonly string[],
): boolean {
  return envKeys.some((key) => keyIsConfigured(key));
}

export function serviceTokenMatchesAnyKey(
  envKeys: readonly string[],
  presented: string,
): boolean {
  return envKeys.some((key) => presentedMatchesKey(key, presented));
}

/**
 * Accept any configured control-plane / satellite event token (fail closed).
 */
export function assertMatchingServiceToken(
  authorization: string | undefined,
  xServiceToken?: string,
  envKeys: readonly string[] = CONTROL_PLANE_SERVICE_TOKEN_ENV_KEYS,
): void {
  const presented = extractServiceToken(authorization, xServiceToken);
  if (!anyServiceTokenKeyConfigured(envKeys)) {
    throw new UnauthorizedException("Internal service token not configured");
  }
  if (!presented || !serviceTokenMatchesAnyKey(envKeys, presented)) {
    throw new UnauthorizedException("Invalid internal service token");
  }
}

export function assertInternalServiceToken(
  authorization: string | undefined,
  envKey = "ORCHESTRATOR_INTERNAL_SERVICE_TOKEN",
  xServiceToken?: string,
): void {
  const token = extractServiceToken(authorization, xServiceToken);
  if (keyIsConfigured(envKey)) {
    if (!token || !presentedMatchesKey(envKey, token)) {
      throw new UnauthorizedException("Invalid internal service token");
    }
    return;
  }
  const fallback = ["CONTROL_PLANE_SERVICE_TOKEN"].find((name) =>
    keyIsConfigured(name),
  );
  if (!fallback) {
    throw new UnauthorizedException("Internal service token not configured");
  }
  if (!token || !presentedMatchesKey(fallback, token)) {
    throw new UnauthorizedException("Invalid internal service token");
  }
}

/** Satellites report capacity — Bearer SATELLITE_EVENT_SERVICE_TOKEN only. */
export function assertSatelliteEventServiceToken(
  authorization: string | undefined,
  xServiceToken?: string,
): void {
  const keys = ["SATELLITE_EVENT_SERVICE_TOKEN"] as const;
  const presented = extractServiceToken(authorization, xServiceToken);
  if (!anyServiceTokenKeyConfigured(keys)) {
    throw new UnauthorizedException("Internal service token not configured");
  }
  const expected = getSecret("SATELLITE_EVENT_SERVICE_TOKEN").trim();
  if (!presented || presented !== expected) {
    if (!presentedMatchesKey("SATELLITE_EVENT_SERVICE_TOKEN", presented ?? "")) {
      throw new UnauthorizedException("Invalid internal service token");
    }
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