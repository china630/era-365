import { cookies } from "next/headers";
import {
  FIN_ACCESS_COOKIE,
  FIN_CP_ACCESS_COOKIE,
  FIN_CP_REFRESH_COOKIE,
  FIN_REFRESH_COOKIE,
} from "./fin-bff-cookies";

export const FINANCE_API_URL =
  process.env.FINANCE_API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://127.0.0.1:4100";

export const CONTROL_PLANE_URL = (
  process.env.CONTROL_PLANE_URL ??
  process.env.NEXT_PUBLIC_CONTROL_PLANE_URL ??
  "http://127.0.0.1:4000"
).replace(/\/$/, "");

export function finApiUrl(path: string): string {
  const base = FINANCE_API_URL.replace(/\/$/, "");
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${base}${normalized}`;
}

export function controlPlaneApiUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${CONTROL_PLANE_URL}${normalized}`;
}

export async function readFinBffTokens(): Promise<{
  accessToken: string | null;
  refreshToken: string | null;
  cpAccessToken: string | null;
  cpRefreshToken: string | null;
}> {
  const jar = await cookies();
  return {
    accessToken: jar.get(FIN_ACCESS_COOKIE)?.value ?? null,
    refreshToken: jar.get(FIN_REFRESH_COOKIE)?.value ?? null,
    cpAccessToken: jar.get(FIN_CP_ACCESS_COOKIE)?.value ?? null,
    cpRefreshToken: jar.get(FIN_CP_REFRESH_COOKIE)?.value ?? null,
  };
}