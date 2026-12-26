/** Remove bearer material from login / refresh / SSO JSON bodies (browser + BFF). */
export function stripSatelliteStaffTokensFromBody<
  T extends Record<string, unknown>,
>(
  out: T,
): Omit<T, "accessToken" | "refreshToken" | "token" | "cpAccessToken" | "cpRefreshToken"> {
  const {
    accessToken: _a,
    refreshToken: _r,
    token: _t,
    cpAccessToken: _cpa,
    cpRefreshToken: _cpr,
    ...rest
  } = out;
  return rest;
}