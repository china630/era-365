import type { StaffSessionServiceKey } from "@era/contracts";
import {
  satelliteStaffAccessCookieName,
  satelliteStaffRefreshCookieName,
} from "./satellite-staff-cookie-names";

export type SatelliteStaffBffLogoutForwardInput = {
  nestLogoutUrl: string;
  service: StaffSessionServiceKey;
  accessToken?: string | null;
  refreshToken?: string | null;
  extraCookiePairs?: Array<{ name: string; value: string }>;
  authorizationHeader?: string | null;
};

/** Build Cookie/Authorization for Nest `POST /api/auth/logout` (access + refresh + optional legacy). */
export function buildSatelliteStaffLogoutForwardHeaders(
  input: Omit<SatelliteStaffBffLogoutForwardInput, "nestLogoutUrl">,
): Record<string, string> | null {
  const parts: string[] = [];
  const accessName = satelliteStaffAccessCookieName(input.service);
  const refreshName = satelliteStaffRefreshCookieName(input.service);
  if (input.accessToken?.trim()) {
    parts.push(`${accessName}=${input.accessToken.trim()}`);
  }
  if (input.refreshToken?.trim()) {
    parts.push(`${refreshName}=${input.refreshToken.trim()}`);
  }
  for (const pair of input.extraCookiePairs ?? []) {
    if (pair.value?.trim()) {
      parts.push(`${pair.name}=${pair.value.trim()}`);
    }
  }
  const headers: Record<string, string> = {};
  if (parts.length) headers.Cookie = parts.join("; ");
  if (input.authorizationHeader?.trim()) {
    headers.Authorization = input.authorizationHeader.trim();
  }
  if (!parts.length && !headers.Authorization) return null;
  return headers;
}

/** Best-effort Nest logout so refresh `jti` is revoked even when access JWT is expired. */
export async function forwardSatelliteStaffLogoutToNest(
  input: SatelliteStaffBffLogoutForwardInput,
): Promise<void> {
  const headers = buildSatelliteStaffLogoutForwardHeaders(input);
  if (!headers) return;
  await fetch(input.nestLogoutUrl, { method: "POST", headers }).catch(() => undefined);
}