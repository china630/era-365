import {
  staffSessionCookieAttributes as contractCookieAttributes,
  staffSessionCookieName as contractCookieName,
  type StaffSessionServiceKey,
} from "@era/contracts";

export { type StaffSessionServiceKey };

/** Resolve configured staff session cookie (env override before ADR name). */
export function resolveStaffSessionCookieName(
  service: StaffSessionServiceKey,
): string {
  const envName = process.env.AUTH_COOKIE_NAME?.trim();
  if (envName) return envName;
  return contractCookieName(service);
}

export function staffSessionCookieSetOptions(input: {
  service: StaffSessionServiceKey;
  maxAgeSec?: number;
}): {
  name: string;
  httpOnly: true;
  sameSite: "lax";
  path: "/";
  secure: boolean;
  maxAge?: number;
} {
  const attrs = contractCookieAttributes({
    maxAgeSec: input.maxAgeSec ?? 60 * 60 * 8,
  });
  return {
    name: resolveStaffSessionCookieName(input.service),
    ...attrs,
  };
}

export function clearStaffSessionCookieOptions(service: StaffSessionServiceKey): {
  name: string;
  httpOnly: true;
  sameSite: "lax";
  path: "/";
  secure: boolean;
  maxAge: 0;
} {
  const attrs = contractCookieAttributes({ maxAgeSec: 0 });
  return {
    name: resolveStaffSessionCookieName(service),
    ...attrs,
    maxAge: 0,
  };
}