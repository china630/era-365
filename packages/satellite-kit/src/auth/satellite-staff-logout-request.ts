import type { StaffSessionServiceKey } from "@era/contracts";
import type { CookieReader } from "./middleware-helpers";
import type { ExpressCookieResponse } from "./express-cookie-response";
import {
  readSatelliteStaffSession,
  type SatelliteSessionUser,
} from "./get-satellite-session";
import { expressKitHeaders } from "../http/kit-call";
import { finishSatelliteStaffLogout } from "./satellite-staff-logout";

type HeaderBag =
  | Headers
  | { get(name: string): string | null }
  | { headers?: Record<string, unknown>; get?: (name: string) => string | undefined };

/** Logout without route guards: read session from cookies/bearer when present, clear cookies, revoke local session. */
export async function handleSatelliteStaffLogoutRequest<U extends SatelliteSessionUser>(
  input: {
    res: ExpressCookieResponse;
    service: StaffSessionServiceKey;
    prisma?: unknown;
    cookies: CookieReader;
    headers: HeaderBag;
    cookieName?: string;
    loadUser: (session: import("./session").SatelliteSessionPayload) => Promise<U | null>;
    verifyAccessToken?: Parameters<typeof readSatelliteStaffSession>[0]["verifyAccessToken"];
    enterTenant?: Parameters<typeof readSatelliteStaffSession>[0]["enterTenant"];
  },
): Promise<void> {
  const headers =
    input.headers instanceof Headers ||
    typeof (input.headers as { get?: unknown }).get === "function"
      ? (input.headers as { get: (name: string) => string | null })
      : expressKitHeaders(input.headers as Parameters<typeof expressKitHeaders>[0]);
  const staff = await readSatelliteStaffSession<U>({
    cookies: input.cookies,
    headers,
    cookieName: input.cookieName,
    loadUser: input.loadUser,
    verifyAccessToken: input.verifyAccessToken,
    enterTenant: input.enterTenant,
    billingGate: undefined,
  });
  await finishSatelliteStaffLogout({
    res: input.res,
    service: input.service,
    prisma: input.prisma,
    sessionSub: staff?.session?.sub,
  });
}