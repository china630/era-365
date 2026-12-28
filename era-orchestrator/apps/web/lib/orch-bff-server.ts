import { cookies } from "next/headers";
import {
  ORCH_ACCESS_COOKIE,
  ORCH_REFRESH_COOKIE,
} from "./orch-bff-cookies";

export const ORCH_API_URL =
  process.env.ORCH_API_URL ??
  process.env.NEXT_PUBLIC_ORCH_API_URL ??
  "http://127.0.0.1:4000";

export function orchApiUrl(path: string): string {
  const base = ORCH_API_URL.replace(/\/$/, "");
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${base}${normalized}`;
}

export async function readOrchBffTokens(): Promise<{
  accessToken: string | null;
  refreshToken: string | null;
}> {
  const jar = await cookies();
  return {
    accessToken: jar.get(ORCH_ACCESS_COOKIE)?.value ?? null,
    refreshToken: jar.get(ORCH_REFRESH_COOKIE)?.value ?? null,
  };
}