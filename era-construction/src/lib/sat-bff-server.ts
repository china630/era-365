import { cookies } from "next/headers";
import {
  satelliteStaffAccessCookieName,
  satelliteStaffRefreshCookieName,
} from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "./sat-bff-config";

export const SATELLITE_NEST_URL =
  process.env.SATELLITE_NEST_URL ??
  process.env.CONSTRUCTION_NEST_URL ??
  "http://127.0.0.1:13207";

export function satNestApiUrl(apiPath: string): string {
  const base = SATELLITE_NEST_URL.replace(/\/$/, "");
  const normalized = apiPath.startsWith("/") ? apiPath : `/${apiPath}`;
  return `${base}${normalized}`;
}

export async function readSatBffTokens(): Promise<{
  accessToken: string | null;
  refreshToken: string | null;
}> {
  const jar = await cookies();
  const access = satelliteStaffAccessCookieName(SAT_STAFF_SERVICE);
  const refresh = satelliteStaffRefreshCookieName(SAT_STAFF_SERVICE);
  return {
    accessToken: jar.get(access)?.value ?? null,
    refreshToken: jar.get(refresh)?.value ?? null,
  };
}
