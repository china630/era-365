import { isStaffBearerTokenRevoked } from "@era/satellite-kit/auth/staff-session-revocation";

/** True when the shared staff revocation store marks this access JWT as logged out. */
export async function orchBffAccessTokenRevoked(
  accessToken: string,
): Promise<boolean> {
  const token = accessToken.trim();
  if (!token) return false;
  return isStaffBearerTokenRevoked(token);
}