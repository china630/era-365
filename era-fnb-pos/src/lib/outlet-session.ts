import { cookies } from "next/headers";

export const OUTLET_COOKIE = "era_fb_outlet_id";

export function outletIdFromCookieHeader(cookieHeader: string | null | undefined): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    if (!trimmed.startsWith(`${OUTLET_COOKIE}=`)) continue;
    const value = decodeURIComponent(trimmed.slice(OUTLET_COOKIE.length + 1)).trim();
    return value || undefined;
  }
  return undefined;
}

export async function getSelectedOutletId(): Promise<string | undefined> {
  try {
    const store = await cookies();
    return store.get(OUTLET_COOKIE)?.value?.trim() || undefined;
  } catch {
    // Nest handlers have no Next request scope; callers pass the Cookie header.
    return undefined;
  }
}
