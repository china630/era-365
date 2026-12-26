import {
  FIN_ACCESS_COOKIE,
  FIN_CP_ACCESS_COOKIE,
  FIN_CP_REFRESH_COOKIE,
  FIN_REFRESH_COOKIE,
} from "./fin-bff-cookies";

function cookieValueFromSetCookieLine(line: string, name: string): string | undefined {
  const prefix = `${name}=`;
  if (!line.startsWith(prefix)) return undefined;
  const rest = line.slice(prefix.length);
  const end = rest.indexOf(";");
  return (end === -1 ? rest : rest.slice(0, end)).trim() || undefined;
}

/** Parse Finance staff / CP tokens from an upstream Nest `Set-Cookie` response. */
export function parseFinStaffCookiesFromUpstreamHeaders(headers: Headers): {
  accessToken?: string;
  refreshToken?: string;
  cpAccessToken?: string;
  cpRefreshToken?: string;
} {
  const lines =
    typeof headers.getSetCookie === "function"
      ? headers.getSetCookie()
      : (() => {
          const single = headers.get("set-cookie");
          return single ? [single] : [];
        })();

  let accessToken: string | undefined;
  let refreshToken: string | undefined;
  let cpAccessToken: string | undefined;
  let cpRefreshToken: string | undefined;

  for (const line of lines) {
    accessToken ??= cookieValueFromSetCookieLine(line, FIN_ACCESS_COOKIE);
    refreshToken ??= cookieValueFromSetCookieLine(line, FIN_REFRESH_COOKIE);
    cpAccessToken ??= cookieValueFromSetCookieLine(line, FIN_CP_ACCESS_COOKIE);
    cpRefreshToken ??= cookieValueFromSetCookieLine(line, FIN_CP_REFRESH_COOKIE);
  }

  return { accessToken, refreshToken, cpAccessToken, cpRefreshToken };
}